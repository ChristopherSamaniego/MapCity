-- Fallas de la app, para poder corregirlas. Sin nada que diga quién es la persona ni dónde estaba.
-- No cambia nada de lo que ya existe.

create table if not exists public.fallas (
  id bigint generated always as identity primary key,
  t timestamptz not null default now(),
  fatal boolean not null,
  mensaje text not null,
  pila text not null,
  version text not null,
  so text not null
);
alter table public.fallas enable row level security; -- sin políticas: solo se escribe con la función

create or replace function public.reportar_fallas(fallas jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  total integer;
begin
  if jsonb_typeof(fallas) <> 'array' or jsonb_array_length(fallas) > 10 then
    raise exception 'se esperaba un arreglo de hasta 10 fallas';
  end if;
  if not public.limite_ok('fallas', jsonb_array_length(fallas), 60) then
    raise exception 'demasiados envíos desde esta conexión; intenta más tarde';
  end if;
  insert into public.fallas (fatal, mensaje, pila, version, so)
  select coalesce(x.fatal, false), left(x.mensaje, 300), left(coalesce(x.pila, ''), 2000), left(coalesce(x.version, ''), 20), left(coalesce(x.so, ''), 40)
  from jsonb_to_recordset(fallas) as x(fatal boolean, mensaje text, pila text, version text, so text)
  where x.mensaje is not null;
  get diagnostics total = row_count;
  return total;
end;
$$;

select cron.schedule('mapcity-limpiar-fallas', '20 9 * * *', $$delete from public.fallas where t < now() - interval '60 days'$$);
