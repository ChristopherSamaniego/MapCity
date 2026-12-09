// Zonas con robos con violencia a automovilistas (carpetas de investigación de la FGJ CDMX 2023–2024,
// agrupadas en celdas de ~300 m; ver scripts/zonas-robo.mjs). Es opcional y viene apagado: solo
// informa por dónde conviene ir con seguros puestos y ventanas arriba, sobre todo de noche.

import zonas from './zonas-robo.json';
import { Capa } from './capa';
import { Punto } from '../motor/tipos';
import { Linea } from '../nav/geometria';

export interface ZonaRobo extends Punto {
  id: string;
  casos: number; // en los dos años
  deNoche: number; // entre las 20:00 y las 6:00
}

export const PERIODO_ROBOS = `${zonas.desde.slice(0, 4)}–${zonas.hasta.slice(0, 4)}`;

export const ZONAS_ROBO = new Capa<ZonaRobo>(
  (zonas.zonas as [number, number, number, number][]).map(([lat, lon, casos, deNoche], i) => ({
    id: `robo-${i}`,
    latitude: lat,
    longitude: lon,
    casos,
    deNoche,
  })),
);

export const esDeNoche = (d = new Date()) => d.getHours() >= 20 || d.getHours() < 6;

/** Zonas a menos de 200 m de la ruta. */
export const zonasRoboEnRuta = (linea: Linea) => ZONAS_ROBO.sobreLinea(linea, 200);

export const textoZonaRobo = (z: ZonaRobo) =>
  `${z.casos} robos con violencia a automovilistas en ${PERIODO_ROBOS}` +
  (z.deNoche ? ` (${z.deNoche} de noche)` : '');
