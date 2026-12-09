// Consejos al acercarse o esperar en un semáforo, a partir del plan estimado.
//
// 1) Onda verde (como el GLOSA de Audi y el "绿波车速" que anuncian Baidu/Amap): a qué velocidad
//    llegarías en verde. Por seguridad SOLO se aconseja bajar la velocidad, nunca subirla, y si
//    llegarías en los últimos segundos del verde se avisa "no alcanzas" para no incitar a acelerar.
// 2) Rondas de espera (como Amap): si hay fila, en cuántos verdes alcanzas a pasar.

import { estadoActual } from './estimador';
import { Plan } from './tipos';

const CONF_MIN = 0.6; // con menos confianza no se aconseja nada
const V_MIN_CONSEJO = 20 / 3.6; // no se sugiere ir más lento que 20 km/h
const MARGEN_VERDE = 3; // s: llegar en los últimos 3 s del verde cuenta como "no alcanzas"
const D_MIN = 80; // m: más cerca ya no se aconseja (mira el semáforo)
const D_MAX = 450; // m

export type Consejo =
  | { tipo: 'llegas_verde' }
  | { tipo: 'reduce'; kmh: number }
  | { tipo: 'no_alcanzas' };

/** Segundos desde `t` hasta que empieza el siguiente verde (0 si ya es verde). */
function hastaVerde(plan: Plan, t: number): number {
  const e = estadoActual(plan, t);
  if (e.fase === 'verde') return 0;
  if (e.fase === 'amarillo') return e.restante + plan.rojo;
  return e.restante;
}

export function consejoOndaVerde(plan: Plan | undefined, ahora: number, distancia: number, v: number): Consejo | null {
  if (!plan || plan.confianza < CONF_MIN || ahora > plan.validoHasta) return null;
  if (distancia < D_MIN || distancia > D_MAX || v < 5) return null;
  const llegada = ahora + (distancia / v) * 1000;
  const e = estadoActual(plan, llegada);
  if (e.fase === 'verde' && e.restante > MARGEN_VERDE) return { tipo: 'llegas_verde' };
  // Llegarías en rojo/amarillo (o justo al final del verde): ¿bajando un poco llegas al siguiente verde?
  const espera = e.fase === 'verde' ? e.restante + plan.amarillo + plan.rojo : hastaVerde(plan, llegada);
  const tVerde = distancia / v + espera + 1; // 1 s después de que cambie
  const vr = distancia / tVerde;
  if (vr >= V_MIN_CONSEJO && vr < v - 1) return { tipo: 'reduce', kmh: Math.floor((vr * 3.6) / 5) * 5 };
  return { tipo: 'no_alcanzas' };
}

// Descarga de una fila: el coche a d metros empieza a moverse REACCION + d/ONDA s después del verde
// y luego acelera hasta la línea. Mismos supuestos que el estimador.
const REACCION = 2;
const ONDA = 5; // m/s
const ACEL = 1.5; // m/s²
const tiempoEnCruzar = (d: number) => REACCION + d / ONDA + Math.sqrt((2 * d) / ACEL);

/** Cuántos verdes faltan para pasar estando detenido a `distancia` m del semáforo (1 = el próximo). */
export function rondasDeEspera(plan: Plan | undefined, distancia: number): number | null {
  if (!plan || plan.confianza < CONF_MIN) return null;
  const d = Math.max(0, distancia - 8); // el nodo del mapa suele estar ~8 m después de la línea de alto
  const util = plan.verde + plan.amarillo / 2;
  // Distancia de fila que se vacía en un verde (bisección: tiempoEnCruzar es creciente)
  let lo = 0;
  let hi = 1000;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (tiempoEnCruzar(m) <= util) lo = m;
    else hi = m;
  }
  if (lo < 5) return null;
  return Math.max(1, Math.ceil(d / lo));
}

export function textoConsejo(c: Consejo): string {
  if (c.tipo === 'llegas_verde') return 'A tu velocidad llegas en verde';
  if (c.tipo === 'reduce') return `Baja a ${c.kmh} km/h y llegas en verde`;
  return 'No alcanzas el verde · levanta el pie';
}

export function textoRondas(n: number): string {
  return n <= 1 ? 'Pasas en el próximo verde' : `Hay fila: pasarás en ~${n} verdes`;
}

// 3) Onda verde de CORREDOR: con la ruta conocida, una velocidad constante con la que pasas varios
//    semáforos seguidos en verde (los sistemas GLOSA comerciales solo miran el semáforo siguiente).
//    Igual que arriba: solo se proponen velocidades MENORES o iguales a la actual y al límite.

export interface Corredor {
  kmh: number;
  verdes: number; // semáforos seguidos que pasarías en verde
  aTuVelocidad: boolean;
}

const D_CORREDOR = 1500; // m hacia adelante
const util = (plan: Plan | undefined, ahora: number): plan is Plan =>
  !!plan && plan.confianza >= CONF_MIN && ahora <= plan.validoHasta;

export function ondaCorredor(
  semaforos: { distancia: number; plan?: Plan }[],
  ahora: number,
  v: number,
  limiteKmh?: number | null,
): Corredor | null {
  if (v < 15 / 3.6) return null;
  // Tramo con datos: desde el siguiente semáforo hasta el primero sin plan confiable
  const tramo: { distancia: number; plan: Plan }[] = [];
  for (const s of [...semaforos].sort((a, b) => a.distancia - b.distancia)) {
    if (s.distancia > D_CORREDOR || !util(s.plan, ahora)) break;
    tramo.push({ distancia: s.distancia, plan: s.plan });
  }
  if (tramo.length < 2 || tramo[0].distancia < D_MIN) return null;
  const verdesA = (vel: number) => {
    let k = 0;
    for (const s of tramo) {
      const e = estadoActual(s.plan, ahora + (s.distancia / vel) * 1000);
      if (e.fase !== 'verde' || e.restante <= MARGEN_VERDE) break;
      k++;
    }
    return k;
  };
  const actual = verdesA(v);
  const tope = Math.min(v * 3.6, limiteKmh ?? Infinity);
  let mejor = { kmh: 0, verdes: 0 };
  for (let kmh = Math.floor(tope / 5) * 5; kmh >= 20; kmh -= 5) {
    const k = verdesA(kmh / 3.6);
    if (k > mejor.verdes) mejor = { kmh, verdes: k };
  }
  if (actual >= 2 && actual >= mejor.verdes) return { kmh: Math.round(v * 3.6), verdes: actual, aTuVelocidad: true };
  if (mejor.verdes >= 2 && mejor.verdes > actual) return { ...mejor, aTuVelocidad: false };
  return null;
}

export function textoCorredor(c: Corredor): string {
  return c.aTuVelocidad
    ? `🌊 Onda verde: a tu velocidad pasas ${c.verdes} semáforos en verde`
    : `🌊 Onda verde: a ${c.kmh} km/h pasas ${c.verdes} semáforos seguidos en verde`;
}
