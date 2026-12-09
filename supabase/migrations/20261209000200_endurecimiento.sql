-- Endurecimiento. PENDIENTE: pedido por el usuario el 2026-12-09, todavía sin aplicar.
--  1) La tabla de eventos ya no acepta escrituras directas: todo pasa por las funciones, que validan.
--  2) Límites por conexión: cuántos datos puede mandar una misma conexión por hora. La conexión se guarda
--     como un resumen (md5) de la IP con una sal secreta que cambia cada día: no se guarda la IP.
--     Los límites son generosos porque muchos teléfonos comparten IP (redes celulares con CGNAT).
--  3) Tope físico por semáforo: no más de 40 eventos por sentido en un mismo minuto.
--  4) Baches: los "días distintos" se cuentan con la fecha del servidor (no la que manda el teléfono) y
--     una conexión suma a lo mucho un golpe por bache al día. Igual para confirmar un semáforo agregado.

-- ---------- 1) Eventos: solo por funciones ----------
drop policy if exists "subir eventos recientes" on public.eventos;
revoke all on public.eventos from anon, authenticated;

-- ---------- 2) Límites por conexión ----------
create table if not exists public.limites (
  clave text primary key,
  ventana timestamptz not null,
  n integer not null
);
alter table public.limites enable row level security; -- sin políticas: solo funciones
revoke all on public.limites from anon, authenticated;

create table if not exists public.sal (
  id boolean primary key default true check (id),
  valor text not null
);
alter table public.sal enable row level security;
revoke all on public.sal from anon, authenticated;
insert into public.sal (valor) values (gen_random_uuid()::text) on conflict (id) do nothing;

/** Resumen de la conexión que hace la petición (o de `quien`, para las funciones Edge). */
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
      nullif(trim(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)), ''),
      'sin-ip'
    )
    || (select s.valor from public.sal s)
    || (now() at time zone 'America/Mexico_City')::date::text
  );
$$;

/** Suma `cantidad` al contador de la acción para esta conexión en la ventana actual. true si sigue dentro del máximo. */
create or replace function public.limite_ok(
  accion text,
  cantidad integer,
  maximo integer,
  ventana_min integer default 60,
  quien text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text := accion || ':' || public.conexion(quien);
  inicio timestamptz := to_timestamp(floor(extract(epoch from now()) / (ventana_min * 60)) * ventana_min * 60);
  total integer;
begin
  insert into public.limites as l (clave, ventana, n)
  values (k, inicio, cantidad)
  on conflict (clave) do update
    set n = case when l.ventana = excluded.ventana then l.n + excluded.n else excluded.n end,
        ventana = excluded.ventana
  returning l.n into total;
  return total <= maximo;
end;
$$;

revoke all on function public.conexion(text) from public, anon, authenticated;
revoke all on function public.limite_ok(text, integer, integer, integer, text) from public, anon, authenticated;
grant execute on function public.limite_ok(text, integer, integer, integer, text) to service_role;

select cron.schedule(
  'mapcity-limpiar-limites',
  '7 * * * *',
  $$delete from public.limites where ventana < now() - interval '2 days'$$
);

-- ---------- 3) Eventos ----------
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
  if not public.limite_ok('eventos', jsonb_array_length(eventos), 20000) then
    raise exception 'demasiados envíos desde esta conexión; intenta más tarde';
  end if;
  insert into public.eventos (semaforo_id, sector, tipo, t, distancia, espera, velocidad)
  select e.semaforo_id, e.sector, e.tipo, e.t, e.distancia, e.espera, e.velocidad
  from (
    select x.*,
      row_number() over (partition by x.semaforo_id, x.sector, date_trunc('minute', x.t) order by x.t) as orden
    from jsonb_to_recordset(eventos) as x(
      semaforo_id text, sector text, tipo text, t timestamptz,
      distancia real, espera real, velocidad real
    )
  ) e
  where e.semaforo_id ~ '^(osm|mly|ssc|usr)-[0-9]{1,20}$'
    and e.sector in ('N', 'E', 'S', 'O')
    and e.t > now() - interval '3 days'
    and e.t < now() + interval '5 minutes'
    and (
      (e.tipo = 'arranque' and e.distancia between 0 and 150 and e.espera between 0 and 600)
      or (e.tipo = 'pase' and e.velocidad between 0 and 60)
    )
    -- Tope físico: no caben más de 40 coches por sentido en un minuto
    and e.orden <= 40
    and (
      select count(*) from public.eventos y
      where y.semaforo_id = e.semaforo_id and y.sector = e.sector
        and y.t >= date_trunc('minute', e.t) and y.t < date_trunc('minute', e.t) + interval '1 minute'
    ) < 40
  on conflict (semaforo_id, sector, tipo, t) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ---------- Paradas ----------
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
  if not public.limite_ok('paradas', jsonb_array_length(paradas), 5000) then
    raise exception 'demasiados envíos desde esta conexión; intenta más tarde';
  end if;
  insert into public.paradas (lat, lon, sector, rumbo, t, espera)
  select p.lat, p.lon, p.sector, p.rumbo, p.t, p.espera
  from jsonb_to_recordset(paradas) as p(lat double precision, lon double precision, sector text, rumbo smallint, t timestamptz, espera smallint)
  where p.lat between 19.05 and 19.95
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

-- ---------- 4) Baches ----------
alter table public.baches add column if not exists recibido timestamptz not null default now();

create or replace function public.subir_baches(golpes jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  g jsonb;
  la double precision;
  lo double precision;
  cuando timestamptz;
  hoy date := (now() at time zone 'America/Mexico_City')::date;
  b public.baches%rowtype;
  n integer := 0;
begin
  if jsonb_typeof(golpes) <> 'array' or jsonb_array_length(golpes) > 200 then
    raise exception 'se esperan hasta 200 golpes';
  end if;
  if not public.limite_ok('baches', jsonb_array_length(golpes), 2000) then
    raise exception 'demasiados envíos desde esta conexión; intenta más tarde';
  end if;
  for g in select * from jsonb_array_elements(golpes) loop
    la := (g->>'lat')::double precision;
    lo := (g->>'lon')::double precision;
    cuando := least(coalesce((g->>'t')::timestamptz, now()), now());
    continue when la is null or lo is null or la not between 19.05 and 19.95 or lo not between -99.45 and -98.75;
    continue when cuando < now() - interval '7 days';
    select * into b from public.baches x
      where x.lat between la - 0.00011 and la + 0.00011
        and x.lon between lo - 0.00012 and lo + 0.00012
      order by (x.lat - la) ^ 2 + (x.lon - lo) ^ 2
      limit 1;
    if found then
      -- Una conexión suma a lo mucho un golpe por bache al día
      continue when not public.limite_ok('bache:' || b.id, 1, 1, 1440);
      update public.baches x set
        golpes = b.golpes + 1,
        -- Días distintos según el servidor: un teléfono no puede inventar fechas
        dias = b.dias + (case when hoy <> (b.recibido at time zone 'America/Mexico_City')::date then 1 else 0 end),
        recibido = now(),
        ultimo = greatest(b.ultimo, cuando),
        lat = (b.lat * least(b.golpes, 20) + la) / (least(b.golpes, 20) + 1),
        lon = (b.lon * least(b.golpes, 20) + lo) / (least(b.golpes, 20) + 1)
      where x.id = b.id;
    else
      insert into public.baches (lat, lon, ultimo) values (la, lo, cuando);
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------- Semáforos agregados ----------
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
  if not public.limite_ok('agregar', 1, 30) then
    raise exception 'demasiados semáforos agregados desde esta conexión; intenta más tarde';
  end if;
  select s.id into existente
  from public.semaforos_agregados s
  where s.lat between agregar_semaforo.lat - 0.00014 and agregar_semaforo.lat + 0.00014
    and s.lon between agregar_semaforo.lon - 0.00015 and agregar_semaforo.lon + 0.00015
  order by (s.lat - agregar_semaforo.lat) ^ 2 + (s.lon - agregar_semaforo.lon) ^ 2
  limit 1;
  if existente is not null then
    -- La misma conexión no puede confirmar el mismo semáforo más de una vez al día
    if not public.limite_ok('marca:' || existente, 1, 1, 1440) then
      return query select s.id, s.marcas from public.semaforos_agregados s where s.id = existente;
      return;
    end if;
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

-- Los permisos de ejecución de las funciones públicas no cambian (create or replace los conserva).
