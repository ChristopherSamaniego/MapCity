-- 1) Acepta semáforos registrados por la SSC (ids "ssc-<número>").
alter table public.eventos drop constraint if exists eventos_semaforo_id_check;
alter table public.eventos add constraint eventos_semaforo_id_check
  check (semaforo_id ~ '^(osm|mly|ssc)-[0-9]{1,20}$');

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
  where e.semaforo_id ~ '^(osm|mly|ssc)-[0-9]{1,20}$'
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

-- 2) Ranking de cruces por tiempo perdido (para el reporte a SEMOVI). Solo datos agregados:
--    por semáforo y sentido, nunca eventos individuales. Mínimo 10 arranques para aparecer.
create or replace function public.ranking_cruces(dias integer default 28)
returns table (
  semaforo_id text,
  sector char(1),
  arranques bigint,
  pases bigint,
  espera_mediana real,
  espera_p85 real,
  hora_pico smallint
)
language sql
stable
security definer
set search_path = ''
as $$
  with recientes as (
    select * from public.eventos
    where t > now() - make_interval(days => least(greatest(dias, 1), 60))
  ),
  por_hora as (
    select semaforo_id, sector,
           extract(hour from t at time zone 'America/Mexico_City')::smallint as hora,
           avg(espera) as espera
    from recientes where tipo = 'arranque'
    group by 1, 2, 3
  ),
  pico as (
    select distinct on (semaforo_id, sector) semaforo_id, sector, hora
    from por_hora order by semaforo_id, sector, espera desc
  )
  select r.semaforo_id, r.sector,
         count(*) filter (where r.tipo = 'arranque') as arranques,
         count(*) filter (where r.tipo = 'pase') as pases,
         (percentile_cont(0.5) within group (order by r.espera) filter (where r.tipo = 'arranque'))::real,
         (percentile_cont(0.85) within group (order by r.espera) filter (where r.tipo = 'arranque'))::real,
         p.hora
  from recientes r
  left join pico p using (semaforo_id, sector)
  group by r.semaforo_id, r.sector, p.hora
  having count(*) filter (where r.tipo = 'arranque') >= 10
  order by 5 desc nulls last
  limit 1000;
$$;

grant execute on function public.ranking_cruces(integer) to anon, authenticated;
