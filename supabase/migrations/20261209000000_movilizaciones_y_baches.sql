-- Agenda de movilizaciones del día (SSC-CDMX), guardada por la función `movilizaciones` con la llave
-- de servicio. Una sola fila. Sin políticas: la app no la lee directo, usa la función.
create table if not exists public.movilizaciones (
  id smallint primary key default 1 check (id = 1),
  datos jsonb, -- sin uso (primera versión); los eventos se arman de crudos + geocodigos
  fecha date, -- fecha de la agenda
  crudos jsonb, -- eventos leídos del PDF, sin coordenadas
  geocodigos jsonb not null default '{}'::jsonb, -- lugar → [lat, lon, aprox] que ubicaron los teléfonos
  revisado timestamptz not null default now(),
  actualizado timestamptz,
  pdf_hash text, -- sha256 del PDF publicado
  propuesto jsonb -- { hash, ips } de un PDF distinto para la misma fecha, en espera de 2.ª conexión
);
alter table public.movilizaciones enable row level security;

-- Baches que los teléfonos detectan solos con el acelerómetro (golpe fuerte lejos de topes conocidos).
-- Solo se guarda el punto del golpe, nunca el recorrido. Golpes a menos de 12 m se juntan en un bache;
-- la app muestra los que tienen golpes en al menos 2 días distintos.
create table if not exists public.baches (
  id bigint generated always as identity primary key,
  lat double precision not null,
  lon double precision not null,
  golpes integer not null default 1,
  dias integer not null default 1,
  ultimo timestamptz not null default now(),
  creado timestamptz not null default now()
);
create index if not exists baches_lat_lon on public.baches (lat, lon);
alter table public.baches enable row level security;

-- Sube golpes [{lat, lon, t}] (máx. 200 por llamada). Devuelve cuántos se aceptaron.
create or replace function public.subir_baches(golpes jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  g jsonb;
  la double precision;
  lo double precision;
  cuando timestamptz;
  b public.baches%rowtype;
  n integer := 0;
begin
  if jsonb_typeof(golpes) <> 'array' or jsonb_array_length(golpes) > 200 then
    raise exception 'se esperan hasta 200 golpes';
  end if;
  for g in select * from jsonb_array_elements(golpes) loop
    la := (g->>'lat')::double precision;
    lo := (g->>'lon')::double precision;
    cuando := least(coalesce((g->>'t')::timestamptz, now()), now());
    -- Solo la ZMVM y golpes de los últimos 7 días
    continue when la is null or lo is null or la not between 19.05 and 19.95 or lo not between -99.45 and -98.75;
    continue when cuando < now() - interval '7 days';
    select * into b from public.baches
      where lat between la - 0.00011 and la + 0.00011
        and lon between lo - 0.00012 and lo + 0.00012
      order by (lat - la) ^ 2 + (lon - lo) ^ 2
      limit 1;
    if found then
      update public.baches set
        golpes = b.golpes + 1,
        dias = b.dias + (case when cuando::date <> b.ultimo::date then 1 else 0 end),
        ultimo = greatest(b.ultimo, cuando),
        -- el punto se mueve hacia el promedio de los golpes
        lat = (b.lat * least(b.golpes, 20) + la) / (least(b.golpes, 20) + 1),
        lon = (b.lon * least(b.golpes, 20) + lo) / (least(b.golpes, 20) + 1)
      where id = b.id;
    else
      insert into public.baches (lat, lon, ultimo) values (la, lo, cuando);
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Baches confirmados (golpes en 2+ días distintos y alguno en los últimos 90 días) dentro de un rectángulo.
create or replace function public.baches_en(sur double precision, oeste double precision, norte double precision, este double precision)
returns table (id bigint, lat double precision, lon double precision, golpes integer, dias integer, ultimo timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select id, lat, lon, golpes, dias, ultimo from public.baches
  where lat between sur and norte and lon between oeste and este
    and dias >= 2 and ultimo > now() - interval '90 days'
    and (norte - sur) < 0.5 and (este - oeste) < 0.5
  order by golpes desc
  limit 2000;
$$;

revoke all on function public.subir_baches(jsonb) from public;
revoke all on function public.baches_en(double precision, double precision, double precision, double precision) from public;
grant execute on function public.subir_baches(jsonb) to anon, authenticated;
grant execute on function public.baches_en(double precision, double precision, double precision, double precision) to anon, authenticated;
