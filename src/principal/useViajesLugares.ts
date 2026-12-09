// Cuánto se tarda en llegar a tus lugares (botones del inicio) y a qué hora salir para llegar a tiempo.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Contingencia } from '../datos/contingencia';
import type { LugarGuardado } from '../datos/lugaresGuardados';
import { programarSalidas } from '../datos/salidas';
import { distancia } from '../motor/geo';
import { proximas } from '../motor/horarios';
import type { Auto } from '../motor/hoyNoCircula';
import type { Punto } from '../motor/tipos';

export interface Estimado {
  seg: number; // saliendo ahora (ruta, semáforos y el tráfico de siempre)
  dura: (llegada: Date) => number; // lo mismo, para llegar a esa hora
  extra: number; // lo que se alarga hoy
}
type Estimar = (desde: Punto, hasta: Punto) => Promise<Estimado | null>;

const MEDIA_HORA = 30 * 60000;
const MAX_ACCESOS = 4;
export const AQUI = 200; // m: ya estás ahí
const clavePunto = (p: Punto) => `${p.latitude.toFixed(3)},${p.longitude.toFixed(3)}`;

export function useViajesLugares({
  lugares,
  ubicacion,
  activo,
  ahora,
  auto,
  contingencia,
  estimar,
  onSinPermiso,
}: {
  lugares: LugarGuardado[];
  ubicacion: Punto | null;
  activo: boolean; // en la pantalla de inicio
  ahora: number;
  auto: Auto;
  contingencia: Contingencia | null;
  estimar: Estimar;
  onSinPermiso: () => void;
}) {
  // Las funciones cambian en cada dibujo; se leen de un ref para no repetir las consultas por eso
  const fn = useRef({ estimar, onSinPermiso });
  useEffect(() => {
    fn.current = { estimar, onSinPermiso };
  });
  const bloque = Math.floor(ahora / MEDIA_HORA);
  const cache = useRef(new Map<string, Estimado>());
  const [tiempos, setTiempos] = useState<Record<string, number>>({}); // id → s desde donde estás
  const [estimados, setEstimados] = useState<Record<string, Estimado>>({}); // id → viaje de su horario

  const accesos = useMemo(() => lugares.slice(0, MAX_ACCESOS), [lugares]);
  const [pedidos, claves] = useMemo(() => {
    const xs: { tipo: 'acceso' | 'horario'; id: string; desde: Punto; hasta: Punto; clave: string }[] = [];
    const poner = (tipo: 'acceso' | 'horario', l: LugarGuardado, desde: Punto | null | undefined) => {
      if (desde && distancia(desde, l) > AQUI)
        xs.push({ tipo, id: l.id, desde, hasta: l, clave: `${bloque}|${clavePunto(desde)}|${clavePunto(l)}` });
    };
    for (const l of accesos) poner('acceso', l, ubicacion);
    for (const l of lugares)
      if (l.horario?.dias.length)
        poner('horario', l, (l.horario.desde && lugares.find((x) => x.id === l.horario!.desde)) || ubicacion);
    return [xs, xs.map((x) => `${x.tipo}:${x.id}:${x.clave}`).join(';')];
  }, [accesos, lugares, ubicacion, bloque]);

  // Una consulta a la vez (el servidor de rutas es gratuito y compartido)
  useEffect(() => {
    if (!activo || !pedidos.length) return;
    let vivo = true;
    (async () => {
      for (const x of pedidos) {
        let e = cache.current.get(x.clave) ?? null;
        if (!e) {
          e = await fn.current.estimar(x.desde, x.hasta).catch(() => null);
          if (e) cache.current.set(x.clave, e);
        }
        if (!vivo) return;
        const r = e;
        if (!r) continue;
        if (x.tipo === 'acceso') setTiempos((t) => ({ ...t, [x.id]: r.seg + r.extra }));
        else setEstimados((t) => ({ ...t, [x.id]: r }));
      }
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `claves` resume `pedidos`
  }, [claves, activo]);

  // ---------- Avisos para salir a tiempo ----------
  const salidas = useMemo(
    () =>
      lugares.flatMap((lugar) => {
        const e = estimados[lugar.id];
        return lugar.horario?.dias.length && e ? [{ lugar, ...e }] : [];
      }),
    [lugares, estimados],
  );
  const hayHorarios = lugares.some((l) => l.horario?.dias.length);
  const habia = useRef(false);
  const { digito, holograma } = auto;
  useEffect(() => {
    // Mientras no se sepa cuánto dura algún viaje, quedan los avisos que ya estaban
    if (hayHorarios && !salidas.length) return;
    if (!hayHorarios && !habia.current && !lugares.length) return;
    habia.current = hayHorarios;
    programarSalidas(salidas, { digito, holograma }, contingencia)
      .then((ok) => !ok && fn.current.onSinPermiso())
      .catch(() => undefined);
  }, [salidas, hayHorarios, lugares.length, digito, holograma, contingencia]);

  const minuto = Math.floor(ahora / 60000); // cada minuto basta
  const proxima = useMemo(() => {
    const t = new Date(minuto * 60000);
    return (
      salidas
        .filter(({ lugar }) => !ubicacion || distancia(ubicacion, lugar) > AQUI)
        .flatMap(({ lugar, dura, extra }) => proximas(lugar.horario!, dura, extra, t, 1).map((x) => ({ ...x, lugar })))
        .filter((x) => x.salida.getTime() - t.getTime() < 90 * 60000)
        .sort((a, b) => a.salida.getTime() - b.salida.getTime())[0] ?? null
    );
  }, [salidas, ubicacion, minuto]);

  return { tiempos, proxima };
}
