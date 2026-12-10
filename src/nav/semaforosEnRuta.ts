// Qué semáforos hay sobre una ruta, en qué orden y cuánto tiempo costarán.

import type { Medido } from '../motor/estimador';
import { sectorDe } from '../motor/geo';
import { Plan, Sector, Semaforo } from '../motor/tipos';
import { cercaDeLinea, Linea, rumboEn } from './geometria';

const MAX_SEPARACION = 12; // m entre el semáforo y la línea de la ruta
const MISMO_CRUCE = 35; // m: nodos más cercanos que esto a lo largo de la ruta son el mismo cruce
const PESO_SUPUESTO = 4; // mediciones a las que equivale lo supuesto
const ESPERA_SIN_DATOS = 15; // s de espera promedio supuesta si no hay plan

export interface SemaforoEnRuta {
  semaforo: Semaforo;
  a: number; // m desde el inicio de la ruta
  sector: Sector; // sentido en que lo cruza la ruta
}

export function semaforosEnRuta(
  linea: Linea,
  enRectangulo: (sur: number, oeste: number, norte: number, este: number) => Semaforo[],
): SemaforoEnRuta[] {
  if (linea.puntos.length < 2) return [];
  const lats = linea.puntos.map((p) => p.latitude);
  const lons = linea.puntos.map((p) => p.longitude);
  const m = 0.0005;
  const candidatos = enRectangulo(
    Math.min(...lats) - m,
    Math.min(...lons) - m,
    Math.max(...lats) + m,
    Math.max(...lons) + m,
  );

  const cerca: (SemaforoEnRuta & { offset: number })[] = [];
  for (const s of candidatos) {
    const pr = cercaDeLinea(linea, s, MAX_SEPARACION);
    if (pr && pr.a > 5)
      cerca.push({ semaforo: s, a: pr.a, offset: pr.offset, sector: sectorDe(rumboEn(linea, pr.a - 5)) });
  }
  cerca.sort((x, y) => x.a - y.a);

  // Un cruce suele tener varios nodos (uno por calle que llega): se queda el más pegado a la ruta
  const res: (SemaforoEnRuta & { offset: number })[] = [];
  for (const c of cerca) {
    const ultimo = res[res.length - 1];
    if (ultimo && c.a - ultimo.a < MISMO_CRUCE) {
      if (c.offset < ultimo.offset) res[res.length - 1] = c;
    } else res.push(c);
  }
  return res.map(({ semaforo, a, sector }) => ({ semaforo, a, sector }));
}

/**
 * Espera promedio (s) en un semáforo si se llega en un momento cualquiera: rojo² / (2·ciclo).
 * Sin tiempos todavía, lo que se ha esperado ahí (con pocas mediciones pesa más lo supuesto).
 */
export function esperaPromedio(plan?: Plan, medido?: Medido): number {
  if (!plan) {
    const n = medido ? medido.paradas + medido.pases : 0;
    return (ESPERA_SIN_DATOS * PESO_SUPUESTO + (medido?.espera ?? 0) * n) / (PESO_SUPUESTO + n);
  }
  const rojo = plan.rojo + plan.amarillo;
  return (rojo * rojo) / (2 * plan.ciclo);
}

