// Cruces con más hechos de tránsito (SSC CDMX, 2021–2024). Actualizar: npm run hechos
// Ordenados de más a menos peligroso; los primeros TOP_ALTO se avisan al manejar.

import datos from './cruces-peligrosos.json';
import callesCruces from './cruces-calles.json';
import { difAngulo, distancia, rumbo } from '../motor/geo';
import { Punto } from '../motor/tipos';

const TOP_ALTO = 300;

export interface CrucePeligroso extends Punto {
  id: string;
  choques: number;
  atropellos: number;
  muertos: number;
  heridos: number;
  nombre: string;
  alto: boolean; // entre los más peligrosos de la ciudad
  /** Tramos de las calles que entran al cruce (~45 m por lado), para pintarlos en el mapa. */
  brazos: Punto[][];
}

const BRAZOS = (callesCruces as unknown as { brazos: Record<string, number[][]> }).brazos;
/** Brazo compacto [lat0, lon0, dLat, dLon, ...] en 1e-5° → puntos. */
function desempacar(b: number[]): Punto[] {
  const pts: Punto[] = [];
  let la = 0;
  let lo = 0;
  for (let i = 0; i + 1 < b.length; i += 2) {
    la += b[i];
    lo += b[i + 1];
    pts.push({ latitude: la / 1e5, longitude: lo / 1e5 });
  }
  return pts;
}

export const periodoPeligro: string = datos.periodo;

export const CRUCES: CrucePeligroso[] = (
  datos.cruces as [number, number, number, number, number, number, string][]
).map(([lat, lon, choques, atropellos, muertos, heridos, nombre], i) => ({
  id: `pel-${i}`,
  latitude: lat,
  longitude: lon,
  choques,
  atropellos,
  muertos,
  heridos,
  nombre,
  alto: i < TOP_ALTO,
  brazos: (BRAZOS[`${lat},${lon}`] ?? []).map(desempacar),
}));

// Índice por celdas de 0.01°
const TAM = 0.01;
const indice = new Map<string, CrucePeligroso[]>();
for (const c of CRUCES) {
  const k = `${Math.floor(c.latitude / TAM)}:${Math.floor(c.longitude / TAM)}`;
  if (!indice.has(k)) indice.set(k, []);
  indice.get(k)!.push(c);
}

export function crucesEnRectangulo(sur: number, oeste: number, norte: number, este: number): CrucePeligroso[] {
  const res: CrucePeligroso[] = [];
  for (let i = Math.floor(sur / TAM); i <= Math.floor(norte / TAM); i++)
    for (let j = Math.floor(oeste / TAM); j <= Math.floor(este / TAM); j++)
      for (const c of indice.get(`${i}:${j}`) ?? [])
        if (c.latitude >= sur && c.latitude <= norte && c.longitude >= oeste && c.longitude <= este) res.push(c);
  return res;
}

export function peligroCerca(p: Punto, radio = 50): CrucePeligroso | null {
  const g = radio / 111000 + 0.0005;
  let mejor: CrucePeligroso | null = null;
  let dMejor = radio;
  for (const c of crucesEnRectangulo(p.latitude - g, p.longitude - g, p.latitude + g, p.longitude + g)) {
    const d = distancia(p, c);
    if (d < dMejor) {
      mejor = c;
      dMejor = d;
    }
  }
  return mejor;
}

/** El cruce muy peligroso más cercano delante del coche. */
export function peligroAdelante(p: Punto, rumboVehiculo: number | null, radio = 300) {
  if (rumboVehiculo == null) return null;
  const g = radio / 111000 + 0.001;
  let mejor: { cruce: CrucePeligroso; distancia: number } | null = null;
  for (const c of crucesEnRectangulo(p.latitude - g, p.longitude - g, p.latitude + g, p.longitude + g)) {
    if (!c.alto) continue;
    const d = distancia(p, c);
    if (d > radio || (mejor && d >= mejor.distancia)) continue;
    if (d > 30 && difAngulo(rumbo(p, c), rumboVehiculo) > 30) continue;
    mejor = { cruce: c, distancia: d };
  }
  return mejor;
}

export function textoPeligro(c: CrucePeligroso): string {
  const partes = [`${c.choques} choques`];
  if (c.atropellos) partes.push(`${c.atropellos} atropellos`);
  if (c.muertos) partes.push(`${c.muertos} ${c.muertos === 1 ? 'muerte' : 'muertes'}`);
  return `${partes.join(', ')} (${periodoPeligro})`;
}
