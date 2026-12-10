-- Tráfico en todas las calles. No borra ni cambia tablas, datos ni permisos.
--  1) subir_flujo acepta, además de la dirección, por cuál de las calles paralelas del cuadro se pasó:
--     van juntas en `dir`, que ahora llega hasta 79 (ver `codigo` en src/motor/flujo.ts).
--  2) flujo_mapa (nueva): lo de este momento y lo habitual a esta hora en una zona de 0.05 grados, para
--     pintarlo en el mapa. Solo promedios: nunca quién pasó ni cuándo.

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
  if not public.limite_ok('flujo', jsonb_array_length(datos), 4000) then
    raise exception 'demasiados envíos desde esta conexión; intenta más tarde';
  end if;
  with validos as (
    select x.i, x.j, x.dir, x.vel, date_bin('5 minutes', x.t, timestamptz '2026-01-01') as t
    from jsonb_to_recordset(datos) as x(i integer, j integer, dir smallint, t timestamptz, vel real)
    where x.i between 12700 and 13300 and x.j between -66300 and -65833 -- Valle de México
      and x.dir between 0 and 79
      and x.vel between 0.3 and 35
      and x.t > now() - interval '3 days' and x.t < now() + interval '5 minutes'
  ),
  buenos as (
    select v.i, v.j, v.dir, v.t, (1 / avg(1 / v.vel))::real as vel
    from validos v
    group by v.i, v.j, v.dir, v.t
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

-- [[i, j, dir, 'vivo' o franja, m/s], ...], a lo mucho 6000: primero lo de este momento.
create or replace function public.flujo_mapa(sur double precision, oeste double precision)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with caja as (
    select floor(sur / 0.0015)::integer as i0, floor((sur + 0.05) / 0.0015)::integer as i1,
           floor(oeste / 0.0015)::integer as j0, floor((oeste + 0.05) / 0.0015)::integer as j1
  ),
  filas as (
    select v.i, v.j, v.dir, 'vivo' as franja, 1 / (percentile_cont(0.5) within group (order by 1 / v.vel)) as vel, 1000 as n
    from public.flujo_vivo v, caja c
    where v.i between c.i0 and c.i1 and v.j between c.j0 and c.j1 and v.t > now() - interval '25 minutes'
    group by v.i, v.j, v.dir
    having count(*) >= 2
    union all
    select h.i, h.j, h.dir, h.franja, 1 / h.pausa, h.n
    from public.flujo_habitual h, caja c
    where h.i between c.i0 and c.i1 and h.j between c.j0 and c.j1
      and h.n >= 3 and h.ultimo > now() - interval '90 days'
      and h.franja = public.franja_de(now())
  ),
  primeras as (select * from filas order by n desc limit 6000)
  select coalesce(jsonb_agg(jsonb_build_array(p.i, p.j, p.dir, p.franja, round(p.vel::numeric, 1))), '[]'::jsonb) from primeras p;
$$;
