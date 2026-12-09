// El mapa de la app. En la versión compilada usa MapLibre (edificios con el estilo de la app, coche
// en 3D, ruta siempre encima de los edificios y el edificio del destino en rosa). En Expo Go, que no
// trae MapLibre, usa el mapa del sistema (Apple Maps en iPhone, Google Maps en Android) con todo lo
// demás igual. Se elige al arrancar: MapLibre no se puede ni importar si falta su parte nativa.

import { TurboModuleRegistry } from 'react-native';
import type { Implementacion } from './tipos';

/** true si la app trae MapLibre (versión compilada); false en Expo Go. */
export const MAPA_PROPIO = TurboModuleRegistry.get('MLRNMapViewModule') != null;

const impl: Implementacion = MAPA_PROPIO
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('./libre/indice').default
  : // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('./google/indice').default;

export const { Mapa, Marcador, Linea, Lineas, Circulos, CapaPuntos, Coche3D } = impl;
export { useMapa, useVistaMapa } from './contexto';
export { CocheVista, COLORES_COCHE, DISENOS, disenoConColor, type DisenoCoche } from './disenos';
export type { Camara, Coord, MapaRef, Region } from './tipos';
