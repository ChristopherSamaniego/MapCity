// El mapa de la app. En la versión compilada usa MapLibre (edificios con el estilo de la app, coche
// en 3D, ruta siempre encima de los edificios y el edificio del destino en rosa). En Expo Go, que no
// trae MapLibre, usa el mapa del sistema (Apple Maps en iPhone, Google Maps en Android) con todo lo
// demás igual. MapLibre no se puede ni importar si falta su parte nativa.
//
// En iPhone, con el tráfico en vivo encendido, el mapa de fondo es el de Apple: pinta el tráfico de este
// momento y es gratis, pero no deja usar esos datos en otro mapa. Lo demás (ruta, semáforos, avisos) es
// lo mismo. En Android el equivalente sería el de Google, que pide una llave con tarjeta.

import { type ComponentType, createContext, createElement, useContext } from 'react';
import { Platform, TurboModuleRegistry } from 'react-native';
import type { Implementacion, MapaProps } from './tipos';

/** true si la app trae MapLibre (versión compilada); false en Expo Go. */
export const MAPA_PROPIO = TurboModuleRegistry.get('MLRNMapViewModule') != null;
/** Se puede ver el tráfico de este momento. */
export const HAY_TRAFICO = Platform.OS === 'ios';

const libre: Implementacion | null = MAPA_PROPIO
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('./libre/indice').default
  : null;
const sistema: Implementacion | null =
  !MAPA_PROPIO || HAY_TRAFICO
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('./google/indice').default
    : null;

const ConSistema = createContext(!libre); // lo que se dibuja tiene que ser del mismo mapa que lo contiene

function segunMapa<P extends object>(de: (i: Implementacion) => ComponentType<P>): ComponentType<P> {
  if (!libre || !sistema) return de((libre ?? sistema)!);
  const [enLibre, enSistema] = [de(libre), de(sistema)];
  return function SegunMapa(props: P) {
    return createElement(useContext(ConSistema) ? enSistema : enLibre, props);
  };
}

/** Con `trafico`, en iPhone cambia al mapa de Apple (se vuelve a montar en `initialRegion`). */
export function Mapa(props: MapaProps) {
  const delSistema = !libre || (!!props.trafico && !!sistema);
  return createElement(
    ConSistema.Provider,
    { value: delSistema },
    createElement((delSistema ? sistema : libre)!.Mapa, props),
  );
}
export const Marcador = segunMapa((i) => i.Marcador);
export const Linea = segunMapa((i) => i.Linea);
export const Lineas = segunMapa((i) => i.Lineas);
export const Circulos = segunMapa((i) => i.Circulos);
export const CapaPuntos = segunMapa((i) => i.CapaPuntos);
export const Coche3D = segunMapa((i) => i.Coche3D);

export { useMapa, useVistaMapa } from './contexto';
export { CocheVista, COLORES_COCHE, DISENOS, disenoConColor, type DisenoCoche } from './disenos';
export type { Camara, Coord, MapaRef, Region } from './tipos';
