import { Punto, Sector } from './tipos';

const R = 6371000;
const rad = (g: number) => (g * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Distancia en metros (haversine). */
export function distancia(a: Punto, b: Punto): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Rumbo de a hacia b en grados (0 = norte, 90 = este). */
export function rumbo(a: Punto, b: Punto): number {
  const dLon = rad(b.longitude - a.longitude);
  const y = Math.sin(dLon) * Math.cos(rad(b.latitude));
  const x =
    Math.cos(rad(a.latitude)) * Math.sin(rad(b.latitude)) -
    Math.sin(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.cos(dLon);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

export function difAngulo(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

export function sectorDe(grados: number): Sector {
  return (['N', 'E', 'S', 'O'] as const)[Math.round(grados / 90) % 4];
}

/** Punto a cierta distancia y rumbo (aproximación plana, válida para < 1 km). */
export function desplazar(p: Punto, grados: number, metros: number): Punto {
  const dn = metros * Math.cos(rad(grados));
  const de = metros * Math.sin(rad(grados));
  return {
    latitude: p.latitude + deg(dn / R),
    longitude: p.longitude + deg(de / (R * Math.cos(rad(p.latitude)))),
  };
}
