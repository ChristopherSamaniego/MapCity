// Dónde se buscan lugares (Photon) y se calculan rutas (OSRM).
// Por omisión, los servidores públicos (gratis, para pruebas y uso moderado). Si hospedas los tuyos
// (ver servidores/LEEME.md), pon su dirección en .env:
//   EXPO_PUBLIC_OSRM_URL=https://rutas.tudominio.mx
//   EXPO_PUBLIC_PHOTON_URL=https://lugares.tudominio.mx
// Va sin la parte final (/route/v1/... o /api/): eso lo agrega la app.

const sinDiagonal = (u: string) => u.trim().replace(/\/+$/, '');

// Expo solo incrusta las variables EXPO_PUBLIC_ escritas así, literalmente (process.env.EXPO_PUBLIC_X).
const OSRM_PROPIO = process.env.EXPO_PUBLIC_OSRM_URL;
const PHOTON_PROPIO = process.env.EXPO_PUBLIC_PHOTON_URL;

export const OSRM_BASE = OSRM_PROPIO ? sinDiagonal(OSRM_PROPIO) : 'https://router.project-osrm.org';
export const PHOTON_BASE = PHOTON_PROPIO ? sinDiagonal(PHOTON_PROPIO) : 'https://photon.komoot.io';

/** Servidores de rutas, en orden: si uno no contesta se usa el siguiente (ver respaldo.ts). */
export const OSRM_BASES = [OSRM_BASE, 'https://routing.openstreetmap.de/routed-car'] as const;
/** Búsqueda de lugares: `${PHOTON}?q=...` */
export const PHOTON = `${PHOTON_BASE}/api/`;

/** ¿Se usan servidores propios? (para mostrarlo en Ajustes) */
export const SERVIDORES_PROPIOS = { rutas: !!OSRM_PROPIO, lugares: !!PHOTON_PROPIO };
