-- Semáforos que los usuarios marcan a mano donde faltan (con el coche detenido o desde casa).
-- Anónimo: solo el punto. Un semáforo a menos de 15 m de otro ya agregado cuenta como confirmación.
-- Ids en la app: "usr-<id>". Se muestran a todos desde 1 marca; con 2 o más se consideran confirmados.
create table if not exists public.semaforos_agregados (
  id bigint generated always as identity primary key,
  lat double precision not null,
  lon double precision not null,
  marcas integer not null default 1,
  creado timestamptz not null default now(),
  ultima timestamptz not null default now()
);
create index if not exists semaforos_agregados_lat_lon on public.semaforos_agregados (lat, lon);
alter table public.semaforos_agregados enable row level security; -- sin políticas: solo vía funciones

create or replace function public.agregar_semaforo(lat double precision, lon double precision)
returns table (id bigint, marcas integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  existente bigint;
begin
  if lat not between 19.05 and 19.95 or lon not between -99.45 and -98.75 then
    raise exception 'fuera de la Zona Metropolitana del Valle de México';
  end if;
  -- ¿Ya hay uno a menos de ~15 m?
  select s.id into existente
  from public.semaforos_agregados s
  where s.lat between agregar_semaforo.lat - 0.00014 and agregar_semaforo.lat + 0.00014
    and s.lon between agregar_semaforo.lon - 0.00015 and agregar_semaforo.lon + 0.00015
  order by (s.lat - agregar_semaforo.lat) ^ 2 + (s.lon - agregar_semaforo.lon) ^ 2
  limit 1;
  if existente is not null then
    return query
      update public.semaforos_agregados s
      set marcas = s.marcas + 1, ultima = now()
      where s.id = existente
      returning s.id, s.marcas;
  else
    return query
      insert into public.semaforos_agregados (lat, lon)
      values (round(agregar_semaforo.lat::numeric, 6), round(agregar_semaforo.lon::numeric, 6))
      returning semaforos_agregados.id, semaforos_agregados.marcas;
  end if;
end;
$$;

create or replace function public.semaforos_agregados_en(sur double precision, oeste double precision, norte double precision, este double precision)
returns table (id bigint, lat double precision, lon double precision, marcas integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.lat, s.lon, s.marcas
  from public.semaforos_agregados s
  where norte - sur <= 0.1 and este - oeste <= 0.1
    and s.lat between sur and norte
    and s.lon between oeste and este
  limit 2000;
$$;

-- Los eventos (arranques y pases) también pueden ser de semáforos agregados
alter table public.eventos drop constraint if exists eventos_semaforo_id_check;
alter table public.eventos add constraint eventos_semaforo_id_check
  check (semaforo_id ~ '^(osm|mly|ssc|usr)-[0-9]{1,20}$');

create or replace function public.subir_eventos(eventos jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if jsonb_typeof(eventos) <> 'array' or jsonb_array_length(eventos) > 500 then
    raise exception 'se esperaba un arreglo de hasta 500 eventos';
  end if;
  insert into public.eventos (semaforo_id, sector, tipo, t, distancia, espera, velocidad)
  select e.semaforo_id, e.sector, e.tipo, e.t, e.distancia, e.espera, e.velocidad
  from jsonb_to_recordset(eventos) as e(
    semaforo_id text, sector text, tipo text, t timestamptz,
    distancia real, espera real, velocidad real
  )
  where e.semaforo_id ~ '^(osm|mly|ssc|usr)-[0-9]{1,20}$'
    and e.sector in ('N', 'E', 'S', 'O')
    and e.t > now() - interval '3 days'
    and e.t < now() + interval '5 minutes'
    and (
      (e.tipo = 'arranque' and e.distancia between 0 and 150 and e.espera between 0 and 600)
      or (e.tipo = 'pase' and e.velocidad between 0 and 60)
    )
  on conflict (semaforo_id, sector, tipo, t) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

grant execute on function public.agregar_semaforo(double precision, double precision) to anon, authenticated;
grant execute on function public.semaforos_agregados_en(double precision, double precision, double precision, double precision) to anon, authenticated;
