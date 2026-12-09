-- Precios de gasolina de la ZMVM (lista pública de la CRE), guardados por la función `gasolina`
-- con la llave de servicio. Una sola fila. Sin políticas: la app no la lee directo, usa la función.
create table if not exists public.precios_gasolina (
  id smallint primary key default 1 check (id = 1),
  datos jsonb not null,
  revisado timestamptz not null default now()
);

alter table public.precios_gasolina enable row level security;
