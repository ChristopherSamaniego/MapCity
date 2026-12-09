-- "Compartir mi llegada": mientras navegas, la app manda tu posición y hora estimada de llegada a la
-- función `llegada`, que las muestra en un enlace que tú compartes. Solo la función (con la llave de
-- servicio) lee y escribe esta tabla. Los viajes caducan solos: 30 min después de llegar o 6 h máximo.

create table if not exists public.viajes_compartidos (
  id text primary key, -- parte pública del enlace (aleatoria)
  token_hash text not null, -- sha256 del token secreto que solo tiene el teléfono que comparte
  destino text not null,
  lat double precision,
  lon double precision,
  llegada timestamptz, -- hora estimada de llegada
  restante integer, -- metros que faltan
  terminado boolean not null default false,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  expira timestamptz not null default now() + interval '6 hours'
);

alter table public.viajes_compartidos enable row level security;
create index if not exists viajes_compartidos_expira on public.viajes_compartidos (expira);

comment on table public.viajes_compartidos is
  'Viajes compartidos (posición y hora de llegada) para el enlace "compartir mi llegada". Caducan solos.';
