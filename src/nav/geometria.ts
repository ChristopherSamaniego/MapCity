// Geometría sobre la línea de una ruta: distancia recorrida, proyección del coche, etc.

import { distancia, rumbo } from '../motor/geo';
import { Punto } from '../motor/tipos';

export interface Linea {
  puntos: Punto[];
  acumulada: number[]; // m desde el inicio hasta cada punto
  total: number;
}

export function crearLinea(puntos: Punto[]): Linea {
  const acumulada = [0];
  for (let i = 1; i < puntos.length; i++) acumulada.push(acumulada[i - 1] + distancia(puntos[i - 1], puntos[i]));
  return { puntos, acumulada, total: acumulada[acumulada.length - 1] ?? 0 };
}

export interface Proyeccion {
  a: number; // m recorridos a lo largo de la ruta
  offset: number; // m de separación entre el punto y la ruta
  segmento: number;
}

/** Distancia del punto p al segmento i de la línea (todo en metros, plano con origen en p). */
function aSegmento(linea: Linea, p: Punto, i: number, kLon: number): Proyeccion {
  const A = linea.puntos[i];
  const B = linea.puntos[i + 1];
  const ax = (A.longitude - p.longitude) * kLon;
  const ay = (A.latitude - p.latitude) * K_LAT;
  const bx = (B.longitude - p.longitude) * kLon;
  const by = (B.latitude - p.latitude) * K_LAT;
  const dx = bx - ax;
  const dy = by - ay;
  const L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
  return {
    a: linea.acumulada[i] + t * (linea.acumulada[i + 1] - linea.acumulada[i]),
    offset: Math.hypot(ax + t * dx, ay + t * dy),
    segmento: i,
  };
}

const K_LAT = 111320;
const kLonEn = (lat: number) => K_LAT * Math.cos((lat * Math.PI) / 180);
const NADA: Proyeccion = { a: 0, offset: Infinity, segmento: 0 };
const mejorQue = (x: Proyeccion, y: Proyeccion) =>
  x.offset < y.offset || (x.offset === y.offset && x.segmento < y.segmento);

// ---------- Índice de tramos por celdas ----------
// Una ruta de 30 km tiene ~2000 tramos: comparar cada punto contra todos es lento en el teléfono cuando
// se revisan miles de semáforos, cruces y tianguis. Cada tramo se anota en las celdas (~220 m) que toca
// y se busca por anillos de celdas alrededor del punto, de cerca a lejos. El resultado es el mismo.
const CELDA = 0.002; // grados
const MIN_TRAMOS_INDICE = 64; // con menos tramos, recorrerlos todos es más rápido que el índice
const indices = new WeakMap<Linea, Map<string, number[]>>();

function indiceDe(linea: Linea): Map<string, number[]> {
  let ind = indices.get(linea);
  if (ind) return ind;
  ind = new Map();
  for (let i = 0; i + 1 < linea.puntos.length; i++) {
    const A = linea.puntos[i];
    const B = linea.puntos[i + 1];
    const i0 = Math.floor(Math.min(A.latitude, B.latitude) / CELDA);
    const i1 = Math.floor(Math.max(A.latitude, B.latitude) / CELDA);
    const j0 = Math.floor(Math.min(A.longitude, B.longitude) / CELDA);
    const j1 = Math.floor(Math.max(A.longitude, B.longitude) / CELDA);
    for (let a = i0; a <= i1; a++)
      for (let b = j0; b <= j1; b++) {
        const k = `${a}:${b}`;
        const lista = ind.get(k);
        if (lista) lista.push(i);
        else ind.set(k, [i]);
      }
  }
  indices.set(linea, ind);
  return ind;
}

/**
 * Busca el tramo más cercano por anillos de celdas, hasta `maxAnillos`. Es exacto: se detiene cuando lo
 * encontrado está más cerca que cualquier celda que falte por revisar.
 */
function buscarPorCeldas(linea: Linea, p: Punto, maxAnillos: number): { mejor: Proyeccion; seguro: boolean } {
  const ind = indiceDe(linea);
  const kLon = kLonEn(p.latitude);
  const celdaM = CELDA * Math.min(K_LAT, kLon); // lado más corto de una celda, en metros
  const ci = Math.floor(p.latitude / CELDA);
  const cj = Math.floor(p.longitude / CELDA);
  const vistos = new Set<number>();
  let mejor = NADA;
  for (let r = 0; r <= maxAnillos; r++) {
    for (let a = -r; a <= r; a++)
      for (let b = -r; b <= r; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; // solo el borde del anillo
        const tramos = ind.get(`${ci + a}:${cj + b}`);
        if (!tramos) continue;
        for (const i of tramos) {
          if (vistos.has(i)) continue;
          vistos.add(i);
          const x = aSegmento(linea, p, i, kLon);
          if (mejorQue(x, mejor)) mejor = x;
        }
      }
    // Todo lo que falta está a más de r celdas completas de distancia
    if (mejor.offset <= r * celdaM) return { mejor, seguro: true };
  }
  // Sin garantía de que sea el más cercano; sí lo es entre los tramos a menos de maxAnillos celdas
  return { mejor, seguro: false };
}

/** Punto más cercano de la línea (buscando entre los segmentos [desde, hasta)). */
export function proyectar(
  linea: Linea,
  p: Punto,
  desde = 0,
  hasta = linea.puntos.length - 1,
  exacto = false,
): Proyeccion {
  const n = linea.puntos.length - 1;
  const toda = desde <= 0 && hasta >= n;
  if (toda && !exacto && n >= MIN_TRAMOS_INDICE) {
    const r = buscarPorCeldas(linea, p, 40); // ~8 km alrededor
    if (r.seguro) return r.mejor;
  }
  const kLon = kLonEn(p.latitude);
  let mejor = NADA;
  for (let i = Math.max(0, desde); i < Math.min(hasta, n); i++) {
    const x = aSegmento(linea, p, i, kLon);
    if (mejorQue(x, mejor)) mejor = x;
  }
  return mejor;
}

/** Proyección sobre la ruta si el punto está a `separacion` m o menos de ella; si no, null. Rápida. */
export function cercaDeLinea(linea: Linea, p: Punto, separacion: number): Proyeccion | null {
  if (linea.puntos.length - 1 < MIN_TRAMOS_INDICE) {
    const r = proyectar(linea, p, 0, linea.puntos.length - 1, true);
    return r.offset <= separacion ? r : null;
  }
  const celdaM = CELDA * Math.min(K_LAT, kLonEn(p.latitude));
  // Todo tramo a `separacion` m o menos cae dentro de estos anillos: si hay uno, este es el más cercano
  const { mejor } = buscarPorCeldas(linea, p, Math.ceil(separacion / celdaM) + 1);
  return mejor.offset <= separacion ? mejor : null;
}

function segmentoEn(linea: Linea, a: number): number {
  let lo = 0;
  let hi = linea.acumulada.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (linea.acumulada[m] <= a) lo = m;
    else hi = m;
  }
  return lo;
}

export function puntoEn(linea: Linea, a: number): Punto {
  if (linea.puntos.length < 2) return linea.puntos[0];
  const i = segmentoEn(linea, Math.max(0, Math.min(a, linea.total)));
  const A = linea.puntos[i];
  const B = linea.puntos[i + 1];
  const largo = linea.acumulada[i + 1] - linea.acumulada[i];
  const t = largo > 0 ? (a - linea.acumulada[i]) / largo : 0;
  return {
    latitude: A.latitude + t * (B.latitude - A.latitude),
    longitude: A.longitude + t * (B.longitude - A.longitude),
  };
}

export function rumboEn(linea: Linea, a: number): number {
  const i = segmentoEn(linea, Math.max(0, Math.min(a, linea.total)));
  return rumbo(linea.puntos[i], linea.puntos[Math.min(i + 1, linea.puntos.length - 1)]);
}

/** Lo que falta de la ruta desde `a` (para dibujarla). */
export function restoDesde(linea: Linea, a: number): Punto[] {
  const i = segmentoEn(linea, a);
  return [puntoEn(linea, a), ...linea.puntos.slice(i + 1)];
}

export function formatoDistancia(m: number): string {
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

export function formatoDuracion(s: number): string {
  const min = Math.round(s / 60);
  if (min < 60) return `${Math.max(1, min)} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}
