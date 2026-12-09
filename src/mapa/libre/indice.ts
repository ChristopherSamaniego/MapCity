// Versión compilada: MapLibre con edificios, coche y destino en 3D propios.
import type { Implementacion } from '../tipos';
import { CapaPuntos, Circulos, Linea, Lineas, Marcador } from './capas';
import { Coche3D } from './coche3d';
import { Mapa } from './mapa';

const libre: Implementacion = { Mapa, Marcador, Linea, Lineas, Circulos, CapaPuntos, Coche3D };
export default libre;
