// Viajes de siempre (casa → trabajo, escuela...). Con los viajes guardados en el teléfono se buscan
// destinos a los que vas al menos 3 veces saliendo más o menos a la misma hora, para sugerirte la ruta
// antes de salir (con marchas, lluvia y semáforos de ese día) y recordarte la hora de salida.

import { distancia } from './geo';
import { Punto } from './tipos';

export interface ViajeHecho extends Punto {
  nombre: string | null; // del destino buscado; null si fue un manejo sin destino
  dia: number; // 0 = domingo
  min: number; // minuto del día en que saliste
  t: number; // ms epoch
  dur?: number; // s que tardaste de verdad (solo si llegaste navegando con la app)
  est?: number; // s que la app calculó al salir (ruta + semáforos, sin marchas ni lluvia)
}

export interface Rutina extends Punto {
  nombre: string;
  min: number; // hora habitual de salida (minuto del día)
  dias: number[]; // días de la semana en que lo has hecho (0 = domingo)
  veces: number;
  duracion?: number; // s que sueles tardar (mediana de tus viajes medidos)
  factor?: number; // cuánto tardas de verdad respecto al cálculo de la app (tráfico de siempre)
}

const RADIO = 300; // m: mismo destino
const VENTANA = 60; // min: misma hora de salida (±)
const MIN_VECES = 3;
const VIGENCIA = 60 * 86400000; // solo los últimos 60 días

const mediana = (xs: number[]) => {
  const o = [...xs].sort((a, b) => a - b);
  return o[Math.floor(o.length / 2)];
};

export function rutinas(viajes: ViajeHecho[], ahora = Date.now()): Rutina[] {
  const recientes = viajes.filter((v) => ahora - v.t < VIGENCIA);
  // 1) Agrupa por destino
  const grupos: ViajeHecho[][] = [];
  for (const v of recientes) {
    const g = grupos.find((x) => distancia(x[0], v) <= RADIO);
    if (g) g.push(v);
    else grupos.push([v]);
  }
  const out: Rutina[] = [];
  for (const g of grupos) {
    // 2) Dentro del destino, la hora de salida más repetida (ventana de ±1 h)
    let mejor: ViajeHecho[] = [];
    for (const v of g) {
      const cerca = g.filter((x) => Math.abs(x.min - v.min) <= VENTANA);
      if (cerca.length > mejor.length) mejor = cerca;
    }
    if (mejor.length < MIN_VECES) continue;
    const nombres = mejor.map((v) => v.nombre).filter((n): n is string => !!n);
    const nombre = nombres.length ? mediaModa(nombres) : 'tu destino habitual';
    const medidos = mejor.filter((v) => v.dur != null && v.dur > 60);
    const conEst = medidos.filter((v) => v.est != null && v.est > 60);
    out.push({
      ...(medidos.length >= 2 ? { duracion: mediana(medidos.map((v) => v.dur!)) } : {}),
      ...(conEst.length >= 2 ? { factor: mediana(conEst.map((v) => v.dur! / v.est!)) } : {}),
      latitude: mejor.reduce((s, v) => s + v.latitude, 0) / mejor.length,
      longitude: mejor.reduce((s, v) => s + v.longitude, 0) / mejor.length,
      nombre,
      min: mediana(mejor.map((v) => v.min)),
      dias: [...new Set(mejor.map((v) => v.dia))].sort(),
      veces: mejor.length,
    });
  }
  return out.sort((a, b) => b.veces - a.veces);
}

function mediaModa(xs: string[]) {
  const c = new Map<string, number>();
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

/** La rutina que toca ahora (de 45 min antes a 30 min después de la hora habitual), si no estás ya ahí. */
export function rutinaAhora(rs: Rutina[], ahora: Date, donde: Punto | null): Rutina | null {
  const m = ahora.getHours() * 60 + ahora.getMinutes();
  return (
    rs.find(
      (r) =>
        r.dias.includes(ahora.getDay()) &&
        m >= r.min - 45 &&
        m <= r.min + 30 &&
        (!donde || distancia(donde, r) > 500),
    ) ?? null
  );
}

export const textoHora = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;

/** Lo que hoy hace el viaje más lento o más rápido que de costumbre (en s). */
export interface ExtrasHoy {
  marchas: number; // marchas o eventos sobre la ruta durante el viaje
  tianguis: number; // tianguis puestos hoy sobre la ruta
  lluvia: 'lloviendo' | 'probable' | null;
}

// Cuánto suele costar cada cosa (estimación gruesa: la app no conoce el tráfico en vivo)
const POR_MARCHA = 6 * 60;
const POR_TIANGUIS = 3 * 60;
const LLUVIA = { lloviendo: 0.2, probable: 0.08 } as const;

function costosHoy(base: number, x: ExtrasHoy) {
  return {
    porMarchas: Math.min(2, x.marchas) * POR_MARCHA,
    porTianguis: Math.min(2, x.tianguis) * POR_TIANGUIS,
    porLluvia: x.lluvia ? base * LLUVIA[x.lluvia] : 0,
  };
}
/** Segundos que hoy alarga un viaje de `base` segundos. */
export function extraHoy(base: number, x: ExtrasHoy): number {
  const c = costosHoy(base, x);
  return c.porMarchas + c.porTianguis + c.porLluvia;
}

export interface HoyRutina {
  extra: number; // s más (o menos, si es negativo) que lo normal
  salida: number; // minuto del día al que conviene salir para llegar a la hora de siempre
  motivo: string | null; // por qué (la causa principal), si la hay
}

/**
 * Compara el viaje de hoy con el de siempre. `estimado` es lo que la app calcula hoy (ruta + semáforos).
 * Lo normal es lo que de verdad sueles tardar; si aún no hay viajes medidos, el mismo cálculo sin estorbos.
 */
export function compararHoy(r: Rutina, estimado: number, x: ExtrasHoy): HoyRutina {
  const base = estimado * (r.factor ?? 1);
  const { porMarchas, porTianguis, porLluvia } = costosHoy(base, x);
  const hoy = base + porMarchas + porTianguis + porLluvia;
  const normal = r.duracion ?? base;
  const extra = hoy - normal;
  const causas: [number, string][] = [
    [porMarchas, x.marchas === 1 ? 'marcha en el camino' : 'marchas en el camino'],
    [porLluvia, x.lluvia === 'lloviendo' ? 'lluvia' : 'puede llover'],
    [porTianguis, 'tianguis'],
  ];
  const principal = causas.filter(([s]) => s > 0).sort((a, b) => b[0] - a[0])[0];
  return {
    extra,
    salida: Math.round(r.min - Math.max(0, extra) / 60),
    motivo: extra >= 120 && principal ? principal[1] : null,
  };
}

/** "Hoy 4 min más de lo normal (marcha en el camino) · sal 8:10". */
export function textoHoy(h: HoyRutina): string {
  const min = Math.round(Math.abs(h.extra) / 60);
  const sal = `sal ${textoHora(((h.salida % 1440) + 1440) % 1440)}`;
  if (min < 2) return `Hoy normal · ${sal}`;
  if (h.extra < 0) return `Hoy ${min} min menos de lo normal · ${sal}`;
  return `Hoy ${min} min más de lo normal${h.motivo ? ` (${h.motivo})` : ''} · ${sal}`;
}
