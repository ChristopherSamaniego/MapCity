// Decide qué dibujar en el mapa: con poco zoom, grupos con el número de semáforos;
// con mucho zoom, cada semáforo. Así se ven TODOS sin trabar el teléfono.

import { Semaforo } from '../motor/tipos';

export type Marcador =
  | { tipo: 'uno'; semaforo: Semaforo }
  | { tipo: 'grupo'; clave: string; latitude: number; longitude: number; total: number; conDatos: number };

export interface Vista {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface Limites {
  deltaIndividual: number; // con menos que esto de alto en pantalla se ve cada semáforo
  maxIndividuales: number; // si hay más que esto en pantalla se agrupan aunque estés cerca
}

/** Mapa con capas propias (MapLibre): aguanta miles de puntos. */
export const LIMITES_CAPA: Limites = { deltaIndividual: 0.05, maxIndividuales: 1500 };
/** Mapa del sistema (Expo Go): cada punto es una vista nativa, así que se agrupan antes. */
export const LIMITES_VISTAS: Limites = { deltaIndividual: 0.022, maxIndividuales: 220 };

const CELDAS = 7; // grupos por lado de pantalla, de lejos
const CELDAS_CERCA = 12; // de cerca pero con demasiados: grupos más chicos

export function marcadores(
  semaforos: Semaforo[],
  vista: Vista,
  tieneDatos: (id: string) => boolean,
  limites: Limites = LIMITES_CAPA,
): Marcador[] {
  const cerca = vista.latitudeDelta <= limites.deltaIndividual;
  if (cerca && semaforos.length <= limites.maxIndividuales)
    return semaforos.map((semaforo) => ({ tipo: 'uno', semaforo }));

  const tam = vista.latitudeDelta / (cerca ? CELDAS_CERCA : CELDAS);
  const celdas = new Map<string, { lat: number; lon: number; total: number; conDatos: number; uno: Semaforo }>();
  for (const s of semaforos) {
    const k = `${Math.floor(s.latitude / tam)}:${Math.floor(s.longitude / tam)}`;
    const c = celdas.get(k);
    if (c) {
      c.lat += s.latitude;
      c.lon += s.longitude;
      c.total++;
      if (tieneDatos(s.id)) c.conDatos++;
    } else {
      celdas.set(k, { lat: s.latitude, lon: s.longitude, total: 1, conDatos: tieneDatos(s.id) ? 1 : 0, uno: s });
    }
  }
  return [...celdas.entries()].map(([clave, c]) =>
    c.total === 1
      ? { tipo: 'uno', semaforo: c.uno }
      : {
          tipo: 'grupo',
          clave,
          latitude: c.lat / c.total,
          longitude: c.lon / c.total,
          total: c.total,
          conDatos: c.conDatos,
        },
  );
}
