import { Dimensions } from 'react-native';
import type { Camara, Region } from '../mapa';
import { distancia } from '../motor/geo';
import { ROSA } from '../ui/tema';

// Constantes y funciones puras de la pantalla principal (antes al inicio de App.tsx).

export const CON_DATOS = ROSA;
export const APRENDIENDO = '#5b93e6'; // semáforo con mediciones, pero todavía sin tiempos
export const MORADO = '#a68fd8'; // marchas, eventos y semáforos descubiertos por la app
export const RUTA = '#dc5f95'; // rosa de la ruta, un poco más claro que el acento para destacar sobre el grafito
export const RUTA_BORDE = '#5e1f3c';
export const RUTA_CLARA = 'rgba(232,110,165,0.55)'; // sobre el tráfico en vivo, para que se vea debajo
export const CDMX: Region = { latitude: 19.4326, longitude: -99.1332, latitudeDelta: 0.05, longitudeDelta: 0.05 };
export const V_BLOQUEO = 2.5; // m/s (~9 km/h): por encima se bloquea la pantalla
export const SEG_ATENTO = 3; // en los últimos segundos del rojo se oculta el número (como hace Audi)
export const V_AUTO = 4.5; // m/s (~16 km/h): a esta velocidad se asume que vas en coche
export const QUIETO_FIN = 10 * 60 * 1000; // ms detenido para terminar solo un manejo automático

export interface Viaje {
  inicio: number;
  metros: number;
  ultimo: { latitude: number; longitude: number } | null;
  segSemaforo: number; // s detenido frente a un semáforo
  segDetenido: number; // s detenido en total (semáforos, tráfico...)
  ultimoT: number;
  semaforos: Set<string>;
  medicionesInicio: number;
}
export interface LimiteActual {
  vel: number;
  nombre: string;
  dudoso: boolean;
  escolar?: boolean;
}
// Cámara del mapa (zoom en la escala de Google Maps; el componente Mapa lo convierte a MapLibre).
export const camaraManejo = (center: Camara['center'], heading: number, v = 0, tresD = true): Camara => ({
  center,
  heading,
  pitch: tresD ? 60 : 0,
  zoom: v > 15 ? 16.8 : 17.6,
  altitude: (v > 15 ? 560 : v > 8 ? 420 : 330) * (tresD ? 1 : 1.3),
});
export const camaraVista = (center: Camara['center']): Camara => ({ center, heading: 0, pitch: 0, zoom: 16, altitude: 1400 });

// Rumbo: el del GPS solo sirve en movimiento; a vuelta de rueda o caminando se usa la brújula.
// Se suaviza para que el mapa no dé tirones (el GPS llega a variar ±30° entre lecturas).
export const V_RUMBO_GPS = 2.5; // m/s (~9 km/h)
export const VOLVER_A_SEGUIR = 20000; // ms sin tocar el mapa para que la cámara vuelva a seguirte
export const difAngulo = (a: number, b: number) => ((b - a + 540) % 360) - 180;
export const suavizarAngulo = (prev: number | null, nuevo: number, k: number) =>
  prev == null ? nuevo : (prev + difAngulo(prev, nuevo) * k + 360) % 360;

/** Márgenes para que la ruta completa quede arriba del panel, en cualquier tamaño de pantalla. */
export function margenesRuta(altoPanel: number) {
  const alto = Dimensions.get('window').height;
  const top = 110;
  return { top, right: 45, left: 45, bottom: Math.min(altoPanel + 30, alto - top - 120) };
}

/** Distancia para avisos: de 50 en 50 lejos, de 10 en 10 al acercarse (para que se vea bajar). */
export const metrosRedondos = (d: number) => String(d < 200 ? Math.max(10, Math.round(d / 10) * 10) : Math.round(d / 50) * 50);
/** Quita los que caen casi encima de otro ya puesto (datos repetidos se ven como doble icono). */
export function sinEncimar<T extends { latitude: number; longitude: number }>(xs: T[], metros: number): T[] {
  const puestos: T[] = [];
  for (const x of xs) if (!puestos.some((p) => distancia(p, x) < metros)) puestos.push(x);
  return puestos;
}
export type ConCalle = {
  latitude: number;
  longitude: number;
  calle: { puntos: { latitude: number; longitude: number }[] } | null;
};
export const centroTianguis = (t: ConCalle) => (t.calle ? t.calle.puntos[Math.floor(t.calle.puntos.length / 2)] : t);
/** Tianguis repetidos en el dato: mismo tramo de calle (o, sin calle, casi el mismo punto). Tramos
 *  seguidos de la misma calle son tianguis distintos y se dibujan todos. */
export function tianguisSinRepetir<T extends ConCalle>(xs: T[]): T[] {
  const puestos: T[] = [];
  for (const t of xs)
    if (!puestos.some((p) => distancia(centroTianguis(p), centroTianguis(t)) < (p.calle && t.calle ? 25 : 60)))
      puestos.push(t);
  return puestos;
}
export const mitad = (r: Region) =>
  [
    r.latitude - r.latitudeDelta / 2,
    r.longitude - r.longitudeDelta / 2,
    r.latitude + r.latitudeDelta / 2,
    r.longitude + r.longitudeDelta / 2,
  ] as const;

/** ¿El punto cae en la región (con un margen para que no aparezcan de golpe en la orilla)? */
export const enRegion = (r: Region, p: { latitude: number; longitude: number }) =>
  Math.abs(p.latitude - r.latitude) < r.latitudeDelta * 0.65 &&
  Math.abs(p.longitude - r.longitude) < r.longitudeDelta * 0.65;
