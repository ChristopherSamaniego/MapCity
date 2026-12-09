-- Último estado conocido de la contingencia ambiental (lo escribe y lee la función `contingencia`
-- con la llave de servicio). Una sola fila. Sin políticas: la app no la lee directo, usa la función.
create table if not exists public.contingencia (
  id smallint primary key default 1 check (id = 1),
  estado jsonb not null,
  revisado timestamptz not null default now()
);

alter table public.contingencia enable row level security;
