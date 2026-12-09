// Lo que hay en el camino, con datos públicos. Actualizar: npm run extras / npm run senales
//  - Topes: OpenStreetMap + señales de tope vistas por Mapillary.
//  - Tianguis: Datos Abiertos CDMX (día y horario de cada uno) + el tramo de calle que ocupan,
//    trazado sobre OpenStreetMap a partir de "CALLE X ENTRE A Y B" (npm run tianguis:calles).
//  - Encharcamientos: sitios recurrentes (Datos Abiertos CDMX); solo importan si está lloviendo.
//  - Zonas escolares: padrón de escuelas públicas y privadas (Datos Abiertos CDMX) + señales de Mapillary.
//  - Señales de ALTO (Mapillary): para no confundir un alto con un semáforo.

import encharcamientos from './encharcamientos.json';
import escuelas from './escuelas.json';
import senales from './senales.json';
import tianguis from './tianguis.json';
import tianguisCalles from './tianguis-calles.json';
import topes from './topes.json';
import { Capa } from './capa';
import { Punto } from '../motor/tipos';
import { cercaDeLinea, Linea } from '../nav/geometria';

const punto = (lat: number, lon: number): Punto => ({ latitude: lat, longitude: lon });

// ---------- Topes ----------
export interface Tope extends Punto {
  id: string;
}
export const TOPES = new Capa<Tope>(
  [...(topes.topes as [number, number][]), ...(senales.tope as [number, number][])].map(([lat, lon], i) => ({
    id: `tope-${i}`,
    ...punto(lat, lon),
  })),
);

// ---------- Tianguis ----------
export interface Tianguis extends Punto {
  id: string;
  dias: number; // máscara de bits: 1 << getDay() (domingo = 0)
  inicio: number; // hora
  fin: number;
  ubicacion: string;
  /** Tramo de calle que ocupa (posible calle cerrada). `exacto`: entre los dos cruces del dato oficial. */
  calle: { exacto: boolean; dudoso: boolean; puntos: Punto[] } | null;
}
const CALLES = tianguisCalles.lineas as unknown as Record<
  string,
  { exacto: boolean; dudoso?: boolean; puntos: [number, number][] }
>;
export const TIANGUIS = new Capa<Tianguis>(
  (tianguis.tianguis as [number, number, number, number, number, string][]).map(
    ([lat, lon, dias, inicio, fin, ubicacion], i) => ({
      id: `tia-${i}`,
      ...punto(lat, lon),
      dias,
      inicio,
      fin,
      ubicacion,
      calle: CALLES[`${lat},${lon}`]
        ? {
            exacto: CALLES[`${lat},${lon}`].exacto,
            dudoso: !!CALLES[`${lat},${lon}`].dudoso,
            puntos: CALLES[`${lat},${lon}`].puntos.map(([a, b]) => punto(a, b)),
          }
        : null,
    }),
  ),
);

/** ¿Está puesto el tianguis a esa hora? (cuenta una hora antes y después por montaje y desmontaje). */
export function tianguisActivo(t: Tianguis, fecha = new Date()): boolean {
  const h = fecha.getHours() + fecha.getMinutes() / 60;
  return (t.dias & (1 << fecha.getDay())) !== 0 && h >= t.inicio - 1 && h < t.fin + 1;
}

/** Tianguis puestos sobre la ruta: el punto a menos de 30 m, o la ruta pasa por la calle que ocupan. */
export const tianguisEnRuta = (linea: Linea, fecha = new Date()) =>
  TIANGUIS.sobreLinea(linea, 400, (t) => tianguisActivo(t, fecha)).filter(
    (t) =>
      cercaDeLinea(linea, t, 30) != null ||
      (t.calle?.puntos.filter((p, i) => i % 2 === 0 && cercaDeLinea(linea, p, 15) != null).length ?? 0) >= 2,
  );

export function nombreDias(mascara: number): string {
  const d = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  return d.filter((_, i) => mascara & (1 << i)).join(', ');
}

// ---------- Encharcamientos ----------
export interface Encharcamiento extends Punto {
  id: string;
  radio: number; // m (el sitio es un área)
}
export const ENCHARCAMIENTOS = new Capa<Encharcamiento>(
  (encharcamientos.sitios as [number, number, number][]).map(([lat, lon, radio], i) => ({
    id: `enc-${i}`,
    ...punto(lat, lon),
    radio: Math.max(60, radio),
  })),
  0.02,
);

export const encharcamientosEnRuta = (linea: Linea) => ENCHARCAMIENTOS.sobreLinea(linea, (e) => e.radio);

/** Sitio de encharcamiento delante (o donde ya estás). */
export function encharcamientoAdelante(p: Punto, rumboVehiculo: number | null) {
  // El radio de búsqueda incluye el tamaño del sitio: se mide al centro
  const c = ENCHARCAMIENTOS.adelante(p, rumboVehiculo, 400 + 400, { cono: 40, junto: 400 });
  if (!c) return null;
  const borde = Math.max(0, c.distancia - c.item.radio);
  return borde <= 300 ? { sitio: c.item, distancia: borde } : null;
}

// ---------- Zonas escolares ----------
const ESCUELAS = new Capa<Punto>(
  [...(escuelas.escuelas as [number, number][]), ...(senales.escolar as [number, number][])].map(([lat, lon]) =>
    punto(lat, lon),
  ),
  0.005,
);

/** Domingo de Pascua (algoritmo de Meeus/Jones/Butcher). */
function pascua(anio: number): Date {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(anio, mes - 1, dia);
}

/** n-ésimo lunes del mes (para los días feriados que se recorren a lunes). */
const lunes = (anio: number, mes: number, n: number) => {
  const primero = new Date(anio, mes, 1).getDay();
  return 1 + ((8 - primero) % 7) + (n - 1) * 7;
};

/**
 * Vacaciones y días sin clases del calendario de la SEP (aproximado: cada ciclo cambia unos días).
 * Verano: 16 de julio al 31 de agosto. Invierno: 20 de diciembre al 6 de enero. Semana Santa y la de
 * Pascua. Feriados oficiales: Constitución, Juárez, 1 de mayo, 16 de septiembre y Revolución.
 */
export function sinClases(fecha = new Date()): boolean {
  const anio = fecha.getFullYear();
  const mes = fecha.getMonth();
  const dia = fecha.getDate();
  if ((mes === 6 && dia >= 16) || mes === 7) return true;
  if ((mes === 11 && dia >= 20) || (mes === 0 && dia <= 6)) return true;
  const p = pascua(anio);
  const inicioSanta = new Date(anio, p.getMonth(), p.getDate() - 6); // lunes de Semana Santa
  const finPascua = new Date(anio, p.getMonth(), p.getDate() + 6); // sábado de la semana de Pascua
  const hoy = new Date(anio, mes, dia);
  if (hoy >= inicioSanta && hoy <= finPascua) return true;
  const feriados = [
    [1, lunes(anio, 1, 1)], // Constitución: primer lunes de febrero
    [2, lunes(anio, 2, 3)], // Natalicio de Juárez: tercer lunes de marzo
    [4, 1],
    [8, 16],
    [10, lunes(anio, 10, 3)], // Revolución: tercer lunes de noviembre
  ];
  return feriados.some(([m, d]) => m === mes && d === dia);
}

/** Horario escolar: lunes a viernes de 7:00 a 19:00, sin contar vacaciones ni feriados. */
export function horarioEscolar(fecha = new Date()): boolean {
  const d = fecha.getDay();
  const h = fecha.getHours();
  return d >= 1 && d <= 5 && h >= 7 && h < 19 && !sinClases(fecha);
}

/** ¿Estás en una zona escolar (a menos de 60 m de una escuela) en horario de clases? */
export function enZonaEscolar(p: Punto, fecha = new Date()): Punto | null {
  if (!horarioEscolar(fecha)) return null;
  return ESCUELAS.cerca(p, 60)[0]?.item ?? null;
}

// ---------- Señales de ALTO ----------
const ALTOS = new Capa<Punto>(
  (senales.alto as [number, number][]).map(([lat, lon]) => punto(lat, lon)),
  0.005,
);

/** ¿Hay una señal de alto a menos de `radio` m? (una parada ahí no es de semáforo). */
export const hayAlto = (p: Punto, radio = 25) => ALTOS.cerca(p, radio).length > 0;

export const totales = {
  topes: TOPES.items.length,
  tianguis: TIANGUIS.items.length,
  encharcamientos: ENCHARCAMIENTOS.items.length,
  escuelas: ESCUELAS.items.length,
  altos: ALTOS.items.length,
};
