-- ON CONFLICT necesita SELECT sobre las columnas de la llave única.
-- Sin política de lectura en RLS, igual no se puede leer ninguna fila.
grant select (semaforo_id, sector, tipo, t) on public.eventos to anon, authenticated;
