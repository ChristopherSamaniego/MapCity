// Encuentra el edificio del destino entre lo que dibuja el mapa. Los mosaicos juntan muchos edificios
// en una sola figura (una manzana o la colonia entera), así que no basta con tomar "el edificio" que
// hay bajo el punto: se busca el polígono que de verdad lo contiene.

import type { Coord } from './tipos';

type Anillo = number[][]; // [lon, lat]
type Poligono = Anillo[]; // el primero es el contorno; los demás, huecos

const M_LAT = 110540;
const mLon = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

/** Más grande que esto ya no es un edificio sino una manzana mal dibujada: mejor no pintarlo. */
const LADO_MAX = 200; // m
const AREA_MAX = 12000; // m²

function dentroDeAnillo(c: Coord, anillo: Anillo): boolean {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i];
    const [xj, yj] = anillo[j];
    if (yi > c.latitude !== yj > c.latitude && c.longitude < ((xj - xi) * (c.latitude - yi)) / (yj - yi) + xi)
      dentro = !dentro;
  }
  return dentro;
}
const contiene = (p: Poligono, c: Coord) =>
  p.length > 0 && dentroDeAnillo(c, p[0]) && !p.slice(1).some((hueco) => dentroDeAnillo(c, hueco));

/** Tamaño del contorno: lados (m) y área (m²). */
function medir(anillo: Anillo) {
  const lons = anillo.map((p) => p[0]);
  const lats = anillo.map((p) => p[1]);
  const kx = mLon(lats[0]);
  const ancho = (Math.max(...lons) - Math.min(...lons)) * kx;
  const largo = (Math.max(...lats) - Math.min(...lats)) * M_LAT;
  let doble = 0;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++)
    doble += (anillo[j][0] - lons[0]) * kx * (anillo[i][1] - lats[0]) * M_LAT - (anillo[i][0] - lons[0]) * kx * (anillo[j][1] - lats[0]) * M_LAT;
  return {
    ancho,
    largo,
    area: Math.abs(doble) / 2,
    centro: [(Math.max(...lons) + Math.min(...lons)) / 2, (Math.max(...lats) + Math.min(...lats)) / 2],
  };
}

/** El agrandado mínimo para que sus paredes no se encimen con las del edificio original (parpadean). */
function agrandar(p: Poligono, m: ReturnType<typeof medir>): Poligono {
  const k = 1 + Math.min(0.1, 0.4 / Math.max(1, Math.min(m.ancho, m.largo) / 2));
  return p.map((anillo) => anillo.map(([x, y]) => [m.centro[0] + (x - m.centro[0]) * k, m.centro[1] + (y - m.centro[1]) * k]));
}

/**
 * El edificio que contiene el punto, o `null` si ninguno (el punto cae en la calle) o si es tan
 * grande que no puede ser uno solo. Con varios, el más chico.
 */
export function edificioEn(figuras: GeoJSON.Feature[], c: Coord): GeoJSON.Feature | null {
  let mejor: { area: number; edificio: GeoJSON.Feature } | null = null;
  for (const f of figuras) {
    const g = f.geometry;
    const poligonos = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const p of poligonos) {
      if (!contiene(p, c)) continue;
      const m = medir(p[0]);
      if (m.ancho > LADO_MAX || m.largo > LADO_MAX || m.area > AREA_MAX) continue;
      if (mejor && mejor.area <= m.area) continue;
      mejor = {
        area: m.area,
        edificio: {
          type: 'Feature',
          geometry: { type: 'Polygon', coordinates: agrandar(p, m) },
          properties: f.properties ?? {},
        },
      };
    }
  }
  return mejor?.edificio ?? null;
}
