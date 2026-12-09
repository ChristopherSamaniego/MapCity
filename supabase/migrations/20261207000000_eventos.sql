-- MapCity: eventos anónimos de semáforos, compartidos entre todos los usuarios.
-- Cada fila es "un coche arrancó / cruzó sin frenar en el semáforo X, sentido Y, a la hora T".
-- No se guarda ningún identificador de usuario ni recorrido.

create table public.eventos (
  id bigint generated always as identity primary key,
  semaforo_id text not null check (semaforo_id ~ '^osm-[0-9]{1,15}$'),
  sector char(1) not null check (sector in ('N', 'E', 'S', 'O')),
  tipo text not null check (tipo in ('arranque', 'pase')),
  t timestamptz not null,
  distancia real check (distancia between 0 and 150),
  espera real check (espera between 0 and 600),
  velocidad real check (velocidad between 0 and 60),
  creado timestamptz not null default now(),
  check (
    (tipo = 'arranque' and distancia is not null and espera is not null)
    or (tipo = 'pase' and velocidad is not null)
  )
);

create index eventos_semaforo_t on public.eventos (semaforo_id, t desc);
-- Evita duplicados si el teléfono reintenta una subida
create unique index eventos_unico on public.eventos (semaforo_id, sector, tipo, t);

alter table public.eventos enable row level security;

-- Cualquiera puede SUBIR eventos recientes; nadie puede leer la tabla directamente
revoke all on public.eventos from anon, authenticated;
grant insert on public.eventos to anon, authenticated;

create policy "subir eventos recientes" on public.eventos
  for insert to anon, authenticated
  with check (t > now() - interval '3 days' and t < now() + interval '5 minutes');

-- Lectura solo a través de esta función: eventos de hasta 300 semáforos, últimos 28 días
create or replace function public.eventos_de(ids text[])
returns table (
  semaforo_id text,
  sector char(1),
  tipo text,
  t timestamptz,
  distancia real,
  espera real,
  velocidad real
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.semaforo_id, e.sector, e.tipo, e.t, e.distancia, e.espera, e.velocidad
  from public.eventos e
  where e.semaforo_id = any (ids[1:300])
    and e.t > now() - interval '28 days'
  order by e.t desc
  limit 20000;
$$;

revoke all on function public.eventos_de(text[]) from public;
grant execute on function public.eventos_de(text[]) to anon, authenticated;

-- Limpieza diaria de eventos viejos (requiere la extensión pg_cron)
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule(
  'mapcity-limpiar-eventos',
  '15 9 * * *', -- 03:15 en CDMX
  $$delete from public.eventos where t < now() - interval '60 days'$$
);
