-- Límite para el tráfico y arreglo del límite por conexión. Aplicada en Supabase el 2026-12-09.
-- Solo reemplaza dos funciones; no toca tablas, datos ni permisos (create or replace los conserva).
--  1) La conexión se toma de cf-connecting-ip, que pone Cloudflare. Antes se usaba el primer valor de
--     x-forwarded-for, que el que llama puede inventar para saltarse los límites.
--  2) subir_flujo: hasta 4000 datos por hora y conexión (unos 20 coches manejando a la vez con la misma
--     IP), y en cada envío cuenta una sola vez cada cuadro, dirección y 5 minutos: un teléfono no puede
--     hacerse pasar por varios coches en un mismo envío. No se guarda qué conexión mandó qué cuadro.

create or replace function public.conexion(quien text default null)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select md5(
    coalesce(
      nullif(quien, ''),
      nullif(trim(h.j ->> 'cf-connecting-ip'), ''),
      nullif(trim(split_part(h.j ->> 'x-forwarded-for', ',', 1)), ''),
      'sin-ip'
    )
    || (select s.valor from public.sal s)
    || (now() at time zone 'America/Mexico_City')::date::text
  )
  from (select nullif(current_setting('request.headers', true), '')::json as j) h;
$$;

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
      and x.dir between 0 and 7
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
