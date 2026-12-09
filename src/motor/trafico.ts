// El tráfico de siempre: cuánto se alarga un viaje según el día y la hora en que se hace.
//
// El servidor de rutas no conoce el tráfico: en la CDMX supone unos 34 km/h (ya con semáforos), cuando
// lo real ronda 17-24 km/h en promedio y 13-19 en hora pico. La curva es una estimación propia: las
// horas salen de los viajes en coche de la Encuesta Origen-Destino 2017 (INEGI) y el tamaño se ajustó
// para dar esas velocidades. No es tráfico en vivo. Se corrige sola con lo que tardas de verdad
// (`ritmoPropio`) y, ya en camino, con lo que llevas recorrido (`loQueFalta`).

import type { ViajeHecho } from './rutinas';

// [hora, veces más que sin tráfico]; entre puntos se interpola
type Curva = [number, number][];
const HABIL: Curva = [[0, 1.05], [2, 1], [5, 1.05], [6, 1.35], [7, 1.7], [8, 1.85], [9, 1.75], [10.5, 1.6], [13, 1.65], [14.5, 1.75], [17, 1.85], [18.5, 2], [19.5, 1.85], [21, 1.4], [22, 1.2], [24, 1.05]];
const SABADO: Curva = [[0, 1.05], [2, 1], [7, 1.1], [9, 1.3], [12, 1.55], [14, 1.7], [16, 1.6], [20, 1.45], [22, 1.25], [24, 1.15]];
const DOMINGO: Curva = [[0, 1.15], [2, 1], [8, 1.1], [11, 1.25], [14, 1.4], [19, 1.4], [21, 1.25], [24, 1.05]];

/** Veces que se alarga un viaje a esa hora (1 = calles libres). */
export function factorHora(d: Date): number {
  const dia = d.getDay();
  const curva = dia === 0 ? DOMINGO : dia === 6 ? SABADO : HABIL;
  const h = d.getHours() + d.getMinutes() / 60;
  const i = curva.findIndex(([x]) => x > h);
  const [h0, f0] = curva[i - 1];
  const [h1, f1] = curva[i];
  return f0 + ((f1 - f0) * (h - h0)) / (h1 - h0);
}

const PASO = 120; // s sin tráfico: el factor cambia a lo largo de un viaje largo

/** Segundos que tarda un viaje que sin tráfico serían `base`, saliendo a esa hora. */
export function conTrafico(base: number, salida: Date, ritmo = 1): number {
  let t = 0;
  for (let falta = base; falta > 0; falta -= PASO)
    t += Math.min(PASO, falta) * factorHora(new Date(salida.getTime() + t * 1000)) * ritmo;
  return t;
}

/** Lo mismo, pero para estar ahí a la hora `llegada`. */
export function paraLlegar(base: number, llegada: Date, ritmo = 1): number {
  let t = 0;
  for (let falta = base; falta > 0; falta -= PASO)
    t += Math.min(PASO, falta) * factorHora(new Date(llegada.getTime() - t * 1000)) * ritmo;
  return t;
}

const MIN_VIAJES = 3;
/**
 * Qué tan rápido te mueves tú respecto a la curva, según tus últimos viajes medidos (1 = igual).
 * Con pocos viajes pesa poco, para que uno raro no descomponga los demás.
 */
export function ritmoPropio(viajes: ViajeHecho[]): number {
  const xs = viajes
    .filter((v) => v.dur != null && v.est != null && v.dur > 60 && v.est > 60)
    .slice(-30)
    .map((v) => v.dur! / conTrafico(v.est!, new Date(v.t)))
    .filter((r) => r > 0.4 && r < 2.5) // fuera de eso hubo una parada o algo raro
    .sort((a, b) => a - b);
  if (xs.length < MIN_VIAJES) return 1;
  const r = xs[Math.floor(xs.length / 2)];
  return 1 + (Math.min(1.6, Math.max(0.6, r)) - 1) * (xs.length / (xs.length + 4));
}

const INERCIA = 600; // s: al principio del viaje manda la estimación; después, lo que de verdad llevas
/**
 * En camino: segundos que faltan. `falta` y `hecho` son sin tráfico; `desde` es cuándo empezó la ruta.
 */
export function loQueFalta(falta: number, hecho: number, desde: number, ahora: number, ritmo = 1): number {
  const previsto = conTrafico(hecho, new Date(desde), ritmo);
  const real = Math.max(0, (ahora - desde) / 1000);
  const k = (INERCIA + real) / (INERCIA + previsto);
  return conTrafico(falta, new Date(ahora), ritmo) * Math.min(1.8, Math.max(0.6, k));
}

/** Con qué tráfico se hizo la estimación. */
export function textoTrafico(d: Date): string {
  const f = factorHora(d);
  return f >= 1.7 ? 'Estimado en hora pico' : f >= 1.35 ? 'Estimado con tráfico' : f >= 1.15 ? 'Estimado con poco tráfico' : 'Estimado sin tráfico';
}
