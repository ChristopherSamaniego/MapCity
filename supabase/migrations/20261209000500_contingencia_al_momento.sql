-- Contingencia al momento. Aplicada en Supabase el 2026-12-09.
-- Cada 5 minutos la base llama a la función `contingencia` para que revise los boletines de la CAMe.
-- Así, cuando un teléfono pregunta, la respuesta ya está lista (antes el primero esperaba ~2.5 s).
-- Gratis: ~8,600 llamadas al mes de las 500,000 del plan. Sirve además para que el proyecto no se pause.
--
-- Cambia __URL__ y __LLAVE__ por EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_KEY (están en .env).

create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'mapcity-contingencia',
  '*/5 * * * *',
  $$select net.http_get(
    url := '__URL__/functions/v1/contingencia',
    headers := '{"apikey": "__LLAVE__"}'::jsonb,
    timeout_milliseconds := 30000
  )$$
);
