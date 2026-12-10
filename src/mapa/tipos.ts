// Tipos del mapa, comunes a las dos versiones: MapLibre (compilada, con 3D propio) y
// react-native-maps (Expo Go: Apple Maps en iPhone, Google Maps en Android).

import type { ComponentType, ReactElement, ReactNode, Ref } from 'react';
import type { DisenoCoche } from './disenos';

export interface Coord {
  latitude: number;
  longitude: number;
}
export interface Region extends Coord {
  latitudeDelta: number;
  longitudeDelta: number;
}
export interface Camara {
  center: Coord;
  heading: number;
  pitch: number;
  zoom: number; // en la escala de Google Maps (mosaicos de 256 px)
  altitude?: number; // solo Apple Maps (metros de la cámara al suelo)
}
export interface MapaRef {
  animateCamera(c: Partial<Camara>, o?: { duration?: number }): void;
  animateToRegion(r: Region, duracion?: number): void;
  fitToCoordinates(
    puntos: Coord[],
    o?: { edgePadding?: { top: number; right: number; bottom: number; left: number }; animated?: boolean },
  ): void;
  getCamera(): Promise<Camara>;
  /** El punto del mapa que queda justo al centro de la pantalla (donde va la mira o el pin). */
  centroPantalla(): Promise<Coord>;
}

/** Dónde va una línea respecto a los edificios: debajo, la ruta (encima de ellos) o encima de todo. */
export type Ranura = 'bajo' | 'ruta' | 'encima' | 'puntos';

export interface MapaProps {
  ref?: Ref<MapaRef>;
  initialRegion: Region;
  noche: boolean;
  enfoque: boolean; // manejando o viendo rutas: sin negocios
  tresD: boolean;
  mostrarUbicacion?: boolean;
  trafico?: boolean; // tráfico del mapa del sistema (solo react-native-maps)
  margenAbajo?: number; // px que tapa un panel: ahí no va el aviso legal del mapa
  resaltar?: Coord | null; // edificio que se pinta en rosa (el destino)
  onRegionChangeComplete?: (r: Region) => void;
  /** El usuario movió el mapa con el dedo (arrastrar, pellizcar o girar). */
  onGesto?: () => void;
  onPress?: (c: Coord) => void;
  onLongPress?: (c: Coord) => void;
  children?: ReactNode;
}

export interface MarcadorProps {
  coordinate: Coord;
  title?: string;
  description?: string;
  onPress?: () => void;
  rumbo?: number; // gira la vista hacia este rumbo del mundo (el coche)
  anchor?: 'center' | 'bottom';
  children: ReactElement;
}

export interface LineaProps {
  id: string;
  puntos: Coord[];
  color: string;
  ancho: number;
  borde?: { color: string; ancho: number };
  punteada?: number[]; // en múltiplos del ancho de la línea
  extremos?: 'round' | 'butt';
  ranura?: Ranura;
  onPress?: () => void;
}

export interface LineasProps {
  id: string;
  lineas: { puntos: Coord[]; color: string; ancho: number; desfase?: number }[]; // desfase: px a la derecha (MapLibre)
  porZoom?: boolean; // ancho y desfase son los de muy cerca; de lejos se adelgazan con la calle
  punteada?: number[];
  extremos?: 'round' | 'butt';
  ranura?: Ranura;
}

export interface CirculosProps {
  id: string;
  zonas: (Coord & { radio: number })[];
  relleno: string;
  borde: string;
}

export interface PuntoCapa extends Coord {
  id: string;
  color: string;
  radio: number; // px
  borde?: string;
  bordeAncho?: number;
  texto?: string; // número dentro del punto (grupos)
}
export interface CapaPuntosProps {
  id: string;
  puntos: PuntoCapa[];
  onPress?: (id: string) => void;
}

export interface Coche3DProps {
  posicion: Coord;
  rumbo: number;
  diseno: DisenoCoche;
  color: string;
}

/** Lo que ofrece cada versión del mapa (MapLibre o react-native-maps). */
export interface Implementacion {
  Mapa: ComponentType<MapaProps>;
  Marcador: ComponentType<MarcadorProps>;
  Linea: ComponentType<LineaProps>;
  Lineas: ComponentType<LineasProps>;
  Circulos: ComponentType<CirculosProps>;
  CapaPuntos: ComponentType<CapaPuntosProps>;
  Coche3D: ComponentType<Coche3DProps>;
}
