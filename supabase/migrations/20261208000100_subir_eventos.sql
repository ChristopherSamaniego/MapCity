-- Subida por función: valida, descarta inválidos/viejos e ignora duplicados.
-- (INSERT ... ON CONFLICT directo desde la API choca con RLS; por eso se usa esta función.)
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
  where e.semaforo_id ~ '^osm-[0-9]{1,15}$'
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

grant execute on function public.subir_eventos(jsonb) to anon, authenticated;

-- PENDIENTE (endurecimiento, opcional): quitar el acceso directo a la tabla, ya que la app
-- solo usa las funciones. No se aplicó porque se rechazó en la sesión del 2026-12-08:
--   drop policy "subir eventos recientes" on public.eventos;
--   revoke all on public.eventos from anon, authenticated;
