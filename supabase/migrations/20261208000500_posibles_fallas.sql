-- Semáforos con posible falla (apagados o en intermitente), detectados de forma pasiva.
-- Misma regla que la app (src/motor/fallas.ts): en una ventana de 30 min nadie se detuvo y hubo
-- pases sin frenar en al menos 5 tramos de 2 min distintos, en un semáforo donde históricamente
-- se detiene una fracción r de los coches; se reporta si (1 - r)^tramos < 0.02.
-- Solo datos agregados por semáforo, sentido y ventana. Para el reporte a SEMOVI / SSC.

create or replace function public.posibles_fallas(horas integer default 168)
returns table (
  semaforo_id text,
  sector char(1),
  inicio timestamptz,
  pases bigint,
  tramos bigint,
  fraccion_paradas real,
  probabilidad double precision
)
language sql
stable
security definer
set search_path = ''
as $$
  with params as (
    select now() - make_interval(hours => least(greatest(horas, 1), 720)) as desde
  ),
  historia as (
    select e.semaforo_id, e.sector,
           count(*) filter (where e.tipo = 'arranque') as arranques,
           count(*) filter (where e.tipo = 'pase') as pases
    from public.eventos e, params p
    where e.t > p.desde - interval '28 days' and e.t <= p.desde
    group by 1, 2
    having count(*) filter (where e.tipo = 'arranque') >= 20
  ),
  ventanas as (
    select e.semaforo_id, e.sector,
           to_timestamp(floor(extract(epoch from e.t) / 1800) * 1800) as inicio,
           count(*) filter (where e.tipo = 'pase') as pases,
           count(*) filter (where e.tipo = 'arranque') as arranques,
           count(distinct floor(extract(epoch from e.t) / 120)) filter (where e.tipo = 'pase') as tramos
    from public.eventos e, params p
    where e.t > p.desde
    group by 1, 2, 3
  ),
  evaluadas as (
    select v.semaforo_id, v.sector, v.inicio, v.pases, v.tramos,
           least(0.8, h.arranques::real / (h.arranques + h.pases))::real as r
    from ventanas v
    join historia h using (semaforo_id, sector)
    where v.arranques = 0 and v.tramos >= 5
  )
  select semaforo_id, sector, inicio, pases, tramos, r, power(1 - r, tramos)
  from evaluadas
  where power(1 - r, tramos) < 0.02
  order by inicio desc
  limit 1000;
$$;

grant execute on function public.posibles_fallas(integer) to anon, authenticated;
