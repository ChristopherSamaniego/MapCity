// Verificentros de la CDMX y del Estado de México, para verlos en el mapa de la app.
// Actualizar: npm run verificentros (DENUE del INEGI, edición de noviembre de 2026).

import type { Punto } from '../motor/tipos';
import { distancia } from '../motor/geo';
import datos from './verificentros.json';

export interface Verificentro extends Punto {
  id: string;
  nombre: string;
  direccion: string;
  edomex: boolean; // ahí verifican las placas del Estado de México; en los demás, las de la CDMX
}

export const VERIFICENTROS: Verificentro[] = (datos.lugares as [number, number, string, string, number][]).map(
  ([latitude, longitude, clave, direccion, edomex], i) => ({
    id: `ver-${i}`,
    latitude,
    longitude,
    nombre: clave ? `Verificentro ${clave}` : 'Verificentro',
    direccion,
    edomex: edomex === 1,
  }),
);

export const SIN_VERIFICENTROS: Verificentro[] = [];

/** Todos, del más cercano al más lejano. */
export const verificentrosPorCercania = (p: Punto): { lugar: Verificentro; distancia: number }[] =>
  VERIFICENTROS.map((lugar) => ({ lugar, distancia: distancia(p, lugar) })).sort((a, b) => a.distancia - b.distancia);
