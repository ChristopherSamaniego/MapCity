// Cámaras y radares de fotocívicas de la CDMX (src/datos/fotocivicas.json).
// Fuente: Datos Abiertos CDMX, Secretaría de Seguridad Ciudadana (CC-BY-4.0). Actualizar: npm run fotocivicas

import datos from './fotocivicas.json';
import { difAngulo, distancia, rumbo } from '../motor/geo';
import { Punto, Sector } from '../motor/tipos';

export interface Camara extends Punto {
  id: string;
  /** Sentido que vigila (hacia dónde avanza el coche); null = ambos sentidos. */
  sector: Sector | null;
  nombre: string;
}

const ANGULO_SECTOR: Record<Sector, number> = { N: 0, E: 90, S: 180, O: 270 };

export const CAMARAS: Camara[] = (datos.camaras as [number, number, string, string][]).map(
  ([lat, lon, sector, nombre], i) => ({
    id: `cam-${i}`,
    latitude: lat,
    longitude: lon,
    sector: (sector || null) as Sector | null,
    nombre,
  }),
);

export function camarasEnRectangulo(sur: number, oeste: number, norte: number, este: number): Camara[] {
  return CAMARAS.filter(
    (c) => c.latitude >= sur && c.latitude <= norte && c.longitude >= oeste && c.longitude <= este,
  );
}

/** La cámara más cercana delante del coche que vigila su sentido de circulación. */
export function camaraAdelante(p: Punto, rumboVehiculo: number | null, radio = 500) {
  if (rumboVehiculo == null) return null;
  let mejor: { camara: Camara; distancia: number } | null = null;
  for (const c of CAMARAS) {
    const d = distancia(p, c);
    if (d > radio || (mejor && d >= mejor.distancia)) continue;
    if (d > 30 && difAngulo(rumbo(p, c), rumboVehiculo) > 35) continue; // no está adelante
    // El sentido de la cámara es aproximado (N/E/S/O): se tolera hasta 70°
    if (c.sector && difAngulo(ANGULO_SECTOR[c.sector], rumboVehiculo) > 70) continue;
    mejor = { camara: c, distancia: d };
  }
  return mejor;
}
