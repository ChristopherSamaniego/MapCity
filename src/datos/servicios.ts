// Servicios para el conductor con datos públicos. Actualizar: npm run extras
//  - Estacionamientos públicos (DENUE/INEGI vía Datos Abiertos CDMX) y parquímetros (Datos Abiertos CDMX).
//  - Gasolineras con precio del día (Comisión Reguladora de Energía, CRE).

import estacionamientos from './estacionamientos.json';
import gasolineras from './gasolineras.json';
import parquimetros from './parquimetros.json';
import { Capa } from './capa';
import { Punto } from '../motor/tipos';
import { cercaDeLinea, type Linea } from '../nav/geometria';

// ---------- Al llegar: dónde dejar el coche ----------
export interface Estacionamiento extends Punto {
  id: string;
  nombre: string;
  calle: string;
}
const ESTACIONAMIENTOS = new Capa<Estacionamiento>(
  (estacionamientos.lugares as [number, number, string, string][]).map(([lat, lon, nombre, calle], i) => ({
    id: `est-${i}`,
    latitude: lat,
    longitude: lon,
    nombre,
    calle,
  })),
);
const PARQUIMETROS = new Capa<Punto>(
  (parquimetros.puntos as [number, number][]).map(([lat, lon]) => ({ latitude: lat, longitude: lon })),
  0.005,
);

export interface Llegada {
  estacionamientos: { lugar: Estacionamiento; distancia: number }[]; // los más cercanos (máx. 3)
  parquimetros: boolean; // la calle del destino es zona de parquímetros (se paga por hora)
  parquimetroCerca: { punto: Punto; distancia: number } | null; // el aparato más cercano (a 300 m o menos)
}

export function infoLlegada(destino: Punto): Llegada {
  return {
    estacionamientos: ESTACIONAMIENTOS.cerca(destino, 500)
      .slice(0, 3)
      .map((c) => ({ lugar: c.item, distancia: c.distancia })),
    parquimetros: PARQUIMETROS.cerca(destino, 150).length >= 2,
    parquimetroCerca: (() => {
      const [c] = PARQUIMETROS.cerca(destino, 300);
      return c ? { punto: c.item, distancia: c.distancia } : null;
    })(),
  };
}

export function textoLlegada(l: Llegada): string | null {
  const partes: string[] = [];
  if (l.estacionamientos.length) {
    const e = l.estacionamientos[0];
    partes.push(`🅿️ ${e.lugar.nombre} a ${Math.round(e.distancia / 10) * 10} m`);
  }
  if (l.parquimetros) partes.push('zona de parquímetros');
  return partes.length ? partes.join(' · ') : null;
}

// ---------- Gasolina ----------
// Precios: CRE (lo que cada gasolinera reporta). Marca, calle y horario: OpenStreetMap.
export type Combustible = 'regular' | 'premium' | 'diesel';
export const NOMBRE_COMBUSTIBLE: Record<Combustible, string> = {
  regular: 'Regular',
  premium: 'Premium',
  diesel: 'Diésel',
};
export interface Gasolinera extends Punto {
  id: string;
  nombre: string; // razón social registrada en la CRE
  regular: number; // $/L (0 = no la vende)
  premium: number;
  diesel: number;
  marca: string; // '' si no se sabe
  calle: string; // dirección de OSM o "cerca de <calle>"
  permiso: string; // permiso de la CRE (PL/…)
  horario: string; // '24 h', horario de OSM o ''
}
type FilaGas = [number, number, string, number, number, number, string?, string?, string?, string?];
export const GASOLINERAS = new Capa<Gasolinera>(
  (gasolineras.estaciones as FilaGas[]).map(
    ([lat, lon, nombre, regular, premium, diesel, marca = '', calle = '', permiso = '', horario = ''], i) => ({
      id: `gas-${i}`,
      latitude: lat,
      longitude: lon,
      nombre,
      regular,
      premium,
      diesel,
      marca,
      calle,
      permiso,
      horario,
    }),
  ),
);
let fechaPrecios: string = gasolineras.actualizado;
/** Cuándo se bajaron los precios que se están mostrando (los de la app o los del servidor). */
export const preciosActualizados = () => fechaPrecios;

const ordenados = (c: Combustible) =>
  GASOLINERAS.items
    .map((g) => g[c])
    .filter((x) => x > 0)
    .sort((a, b) => a - b);
const cuartil = (xs: number[], q: number) => xs[Math.floor(xs.length * q)] ?? 0;
/** Precio típico de cada combustible en la zona (mediana). Se recalcula al llegar precios nuevos. */
export const MEDIANA: Record<Combustible, number> = { regular: 24, premium: 0, diesel: 0 };
/** "Barato": el 25% más barato de la zona. */
export const BARATO: Record<Combustible, number> = { regular: 0, premium: 0, diesel: 0 };
function recalcular() {
  for (const c of ['regular', 'premium', 'diesel'] as const) {
    const xs = ordenados(c);
    MEDIANA[c] = cuartil(xs, 0.5) || (c === 'regular' ? 24 : 0);
    BARATO[c] = cuartil(xs, 0.25);
  }
}
recalcular();
export const PRECIO_REGULAR = MEDIANA.regular;

// ---------- Precios del día (función `gasolina` de Supabase) ----------
// La app trae una copia con marca y dirección; del servidor solo llegan los precios del día, que se
// unen por número de permiso. Las gasolineras nuevas se agregan sin marca.
export interface PreciosDelDia {
  actualizado: string;
  estaciones: [string, number, number, string, number, number, number][];
}
const porPermiso = new Map(GASOLINERAS.items.filter((g) => g.permiso).map((g) => [g.permiso, g]));

/** Aplica los precios del día si son más recientes que los que se muestran. */
export function aplicarPrecios(d: PreciosDelDia): boolean {
  if (!d?.actualizado || !Array.isArray(d.estaciones) || d.actualizado <= fechaPrecios) return false;
  for (const [permiso, lat, lon, nombre, regular, premium, diesel] of d.estaciones) {
    const g = porPermiso.get(permiso);
    if (g) Object.assign(g, { regular, premium, diesel });
    else {
      const nueva: Gasolinera = {
        id: `gas-${permiso}`,
        latitude: lat,
        longitude: lon,
        nombre,
        regular,
        premium,
        diesel,
        marca: '',
        calle: '',
        permiso,
        horario: '',
      };
      GASOLINERAS.agregar(nueva);
      porPermiso.set(permiso, nueva);
    }
  }
  fechaPrecios = d.actualizado;
  recalcular();
  return true;
}

/** Lugar del precio entre las gasolineras a menos de `radio` m: 1 = la más barata. */
export function lugarPrecio(g: Gasolinera, c: Combustible, radio = 3000) {
  const precios = GASOLINERAS.cerca(g, radio, (x) => x[c] > 0).map((x) => x.item[c]);
  return { lugar: precios.filter((x) => x < g[c]).length + 1, de: precios.length };
}

/** El combustible `c` más barato a menos de `radio` m (a igual precio, la más cercana). */
export function gasolinaBarata(
  p: Punto,
  c: Combustible = 'regular',
  radio = 3000,
): { estacion: Gasolinera; distancia: number } | null {
  const cerca = GASOLINERAS.cerca(p, radio, (g) => g[c] > 0);
  if (!cerca.length) return null;
  const mejor = cerca.reduce((m, x) => (x.item[c] < m.item[c] ? x : m));
  return { estacion: mejor.item, distancia: mejor.distancia };
}

/** Color de cada marca para el marcador del mapa. */
export const COLOR_MARCA: Record<string, string> = {
  Pemex: '#0b7a3e',
  G500: '#1d4fa3',
  BP: '#009b3a',
  Shell: '#e3120b',
  TotalEnergies: '#d6001c',
  Repsol: '#ff6a13',
  Hidrosina: '#00539b',
  'Oxxo Gas': '#d52b1e',
  Mobil: '#1a3e8c',
  Gulf: '#f47b20',
  'Red Energy': '#c8102e',
  '7-Eleven': '#008163',
  Valero: '#005eb8',
  Arco: '#0033a0',
  Chevron: '#0054a4',
};

// ---------- Costo de esperar con el motor encendido ----------
// Un auto de ~2 L en ralentí gasta ~0.6 L/h (Departamento de Energía de EE. UU.).
// La gasolina emite ~2.3 kg de CO₂ por litro quemado.
const LITROS_POR_HORA_RALENTI = 0.6;
const CO2_POR_LITRO = 2.3;

export function costoRalenti(segundos: number, precio = PRECIO_REGULAR) {
  const litros = (segundos / 3600) * LITROS_POR_HORA_RALENTI;
  return { litros, pesos: litros * precio, co2: litros * CO2_POR_LITRO };
}

// ---------- Costo de gasolina de un viaje ----------
/** Litros y pesos de gasolina para recorrer `metros` con un rendimiento de `kmPorLitro` al precio dado. */
export function costoGasolina(metros: number, kmPorLitro: number, precio: number) {
  const litros = metros / 1000 / Math.max(1, kmPorLitro);
  return { litros, pesos: litros * precio };
}

// ---------- Parada en el camino ----------

/** Gasolineras a menos de 150 m de la ruta (ni justo al salir ni al llegar), las más baratas primero. */
export function gasolinerasSobreRuta(linea: Linea, c: Combustible, max = 3): (Gasolinera & { a: number })[] {
  if (linea.puntos.length < 2) return [];
  const lats = linea.puntos.map((p) => p.latitude);
  const lons = linea.puntos.map((p) => p.longitude);
  const m = 0.002;
  const fuera = new Set<string>(); // misma marca y precio casi en el mismo punto: una sola
  return GASOLINERAS.enRectangulo(Math.min(...lats) - m, Math.min(...lons) - m, Math.max(...lats) + m, Math.max(...lons) + m)
    .filter((g) => g[c] > 0)
    .flatMap((g) => {
      const pr = cercaDeLinea(linea, g, 150);
      return pr && pr.a > 500 && pr.a < linea.total - 500 ? [{ ...g, a: pr.a }] : [];
    })
    .sort((x, y) => x[c] - y[c] || x.a - y.a)
    .filter((g) => {
      const k = `${g.marca}|${g[c].toFixed(2)}|${Math.round(g.a / 300)}`;
      if (fuera.has(k)) return false;
      fuera.add(k);
      return true;
    })
    .slice(0, max);
}
