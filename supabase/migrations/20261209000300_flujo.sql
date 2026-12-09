-- Tráfico propio de MapCity. Aplicada en Supabase el 2026-12-09.
-- Cada fila que llega es "en este cuadro de ~160 m, hacia esta dirección, se avanzó a esta velocidad".
-- Sin usuario, sin recorrido y sin los primeros ni últimos 500 m de cada viaje (los quita el teléfono).
--  - flujo_vivo: lo de la última hora; se borra solo. Únicamente se muestra donde pasaron 2 coches o más.
--  - flujo_habitual: el promedio por tipo de día y hora. Ya no guarda datos sueltos y casi no ocupa.

create table if not exists public.flujo_vivo (
  i integer not null, -- cuadro: floor(lat / 0.0015)
  j integer not null, -- cuadro: floor(lon / 0.0015)
  dir smallint not null, -- hacia dónde: 0 norte, 2 oriente, 4 sur, 6 poniente
  t timestamptz not null,
  vel real not null -- m/s
);
create index if not exists flujo_vivo_cuadro on public.flujo_vivo (i, j);
create index if not exists flujo_vivo_t on public.flujo_vivo (t);

create table if not exists public.flujo_habitual (
  i integer not null,
  j integer not null,
  dir smallint not null,
  franja text not null, -- H8 = día hábil a las 8, S14 = sábado a las 14, D11 = domingo a las 11
  n integer not null,
  pausa real not null, -- s por metro (así el promedio de velocidades sale bien)
  ultimo timestamptz not null default now(),
  primary key (i, j, dir, franja)
);

alter table public.flujo_vivo enable row level security; -- sin políticas: solo por funciones
alter table public.flujo_habitual enable row level security;
revoke all on public.flujo_vivo from anon, authenticated;
revoke all on public.flujo_habitual from anon, authenticated;

create or replace function public.franja_de(t timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select (case extract(dow from l) when 0 then 'D' when 6 then 'S' else 'H' end) || extract(hour from l)::integer::text
  from (select t at time zone 'America/Mexico_City' as l) x;
$$;

-- Sube datos [{i, j, dir, t, vel}] (máx. 300). Devuelve cuántos se aceptaron.
create or replace function public.subir_flujo(datos jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  total integer;
begin
  if jsonb_typeof(datos) <> 'array' or jsonb_array_length(datos) > 300 then
    raise exception 'se esperaba un arreglo de hasta 300 datos';
  end if;
  with buenos as (
    select x.i, x.j, x.dir, x.vel, date_bin('5 minutes', x.t, timestamptz '2026-01-01') as t
    from jsonb_to_recordset(datos) as x(i integer, j integer, dir smallint, t timestamptz, vel real)
    where x.i between 12700 and 13300 and x.j between -66300 and -65833 -- Valle de México
      and x.dir between 0 and 7
      and x.vel between 0.3 and 35
      and x.t > now() - interval '3 days' and x.t < now() + interval '5 minutes'
  ),
  vivo as (
    insert into public.flujo_vivo (i, j, dir, t, vel)
    select b.i, b.j, b.dir, b.t, b.vel from buenos b
    where b.t > now() - interval '30 minutes'
      and (select count(*) from public.flujo_vivo v where v.i = b.i and v.j = b.j and v.dir = b.dir) < 60
  ),
  habitual as (
    insert into public.flujo_habitual as h (i, j, dir, franja, n, pausa)
    select b.i, b.j, b.dir, public.franja_de(b.t), count(*)::integer, avg(1 / b.vel)::real
    from buenos b
    group by 1, 2, 3, 4
    on conflict (i, j, dir, franja) do update set
      -- Lo reciente pesa más: a lo mucho cuentan los últimos ~50 coches
      pausa = (h.pausa * least(h.n, 50) + excluded.pausa * excluded.n) / (least(h.n, 50) + excluded.n),
      n = least(h.n, 50) + excluded.n,
      ultimo = now()
  )
  select count(*) into total from buenos;
  return total;
end;
$$;

-- Tráfico de un rectángulo (~5.5 km de lado): [[i, j, dir, 'vivo' o franja, m/s], ...].
-- Lo habitual, desde una hora antes hasta cuatro después de ahora.
create or replace function public.flujo_en(sur double precision, oeste double precision, norte double precision, este double precision)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with caja as (
    select floor(sur / 0.0015)::integer as i0, floor(norte / 0.0015)::integer as i1,
           floor(oeste / 0.0015)::integer as j0, floor(este / 0.0015)::integer as j1
    where norte - sur between 0 and 0.06 and este - oeste between 0 and 0.06
  ),
  filas as (
    select v.i, v.j, v.dir, 'vivo' as franja,
           1 / (percentile_cont(0.5) within group (order by 1 / v.vel)) as vel
    from public.flujo_vivo v, caja c
    where v.i between c.i0 and c.i1 and v.j between c.j0 and c.j1 and v.t > now() - interval '25 minutes'
    group by v.i, v.j, v.dir
    having count(*) >= 2
    union all
    select h.i, h.j, h.dir, h.franja, 1 / h.pausa
    from public.flujo_habitual h, caja c
    where h.i between c.i0 and c.i1 and h.j between c.j0 and c.j1
      and h.n >= 3 and h.ultimo > now() - interval '90 days'
      and h.franja in (select public.franja_de(now() + make_interval(hours => x)) from generate_series(-1, 4) as x)
  )
  select coalesce(jsonb_agg(jsonb_build_array(f.i, f.j, f.dir, f.franja, round(f.vel::numeric, 1))), '[]'::jsonb) from filas f;
$$;

revoke all on function public.subir_flujo(jsonb) from public;
revoke all on function public.flujo_en(double precision, double precision, double precision, double precision) from public;
grant execute on function public.subir_flujo(jsonb) to anon, authenticated;
grant execute on function public.flujo_en(double precision, double precision, double precision, double precision) to anon, authenticated;

select cron.schedule('mapcity-flujo-vivo', '*/10 * * * *', $$delete from public.flujo_vivo where t < now() - interval '1 hour'$$);
select cron.schedule('mapcity-flujo-habitual', '40 9 * * 0', $$delete from public.flujo_habitual where ultimo < now() - interval '120 days'$$);
