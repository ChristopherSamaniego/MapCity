-- Paradas sin semáforo conocido: sirven para descubrir semáforos que faltan en OpenStreetMap.
-- Anónimas: punto (~1 m), sentido, hora de arranque y espera. Sin usuario ni recorrido.
create table public.paradas (
  id bigint generated always as identity primary key,
  lat double precision not null,
  lon double precision not null,
  sector char(1) not null,
  rumbo smallint not null,
  t timestamptz not null,
  espera smallint not null,
  creado timestamptz not null default now()
);
create index paradas_lat_lon on public.paradas (lat, lon);
create unique index paradas_unico on public.paradas (lat, lon, t);
alter table public.paradas enable row level security; -- sin políticas: solo vía funciones

create or replace function public.subir_paradas(paradas jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if jsonb_typeof(paradas) <> 'array' or jsonb_array_length(paradas) > 500 then
    raise exception 'se esperaba un arreglo de hasta 500 paradas';
  end if;
  insert into public.paradas (lat, lon, sector, rumbo, t, espera)
  select p.lat, p.lon, p.sector, p.rumbo, p.t, p.espera
  from jsonb_to_recordset(paradas) as p(lat double precision, lon double precision, sector text, rumbo smallint, t timestamptz, espera smallint)
  where p.lat between 19.05 and 19.95          -- Zona Metropolitana del Valle de México
    and p.lon between -99.45 and -98.75
    and p.sector in ('N', 'E', 'S', 'O')
    and p.rumbo between 0 and 359
    and p.espera between 5 and 180
    and p.t > now() - interval '3 days'
    and p.t < now() + interval '5 minutes'
  on conflict (lat, lon, t) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Paradas de los últimos 28 días en un rectángulo (máx. ~11 km de lado)
create or replace function public.paradas_en(sur double precision, oeste double precision, norte double precision, este double precision)
returns table (lat double precision, lon double precision, sector char(1), rumbo smallint, t timestamptz, espera smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select p.lat, p.lon, p.sector, p.rumbo, p.t, p.espera
  from public.paradas p
  where norte - sur <= 0.1 and este - oeste <= 0.1
    and p.lat between sur and norte
    and p.lon between oeste and este
    and p.t > now() - interval '28 days'
  order by p.t desc
  limit 20000;
$$;

grant execute on function public.subir_paradas(jsonb) to anon, authenticated;
grant execute on function public.paradas_en(double precision, double precision, double precision, double precision) to anon, authenticated;

select cron.schedule(
  'mapcity-limpiar-paradas',
  '20 9 * * *',
  $$delete from public.paradas where t < now() - interval '60 days'$$
);
