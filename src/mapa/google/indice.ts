// Versión para Expo Go: react-native-maps (Apple Maps en iPhone, Google Maps en Android).
import type { Implementacion } from '../tipos';
import { CapaPuntos, Circulos, Coche3D, Linea, Lineas, Marcador } from './capas';
import { Mapa } from './mapa';

const google: Implementacion = { Mapa, Marcador, Linea, Lineas, Circulos, CapaPuntos, Coche3D };
export default google;
