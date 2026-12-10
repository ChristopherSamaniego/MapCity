// Direcciones con el geocodificador del teléfono (el de Apple en iPhone, el de Google en Android): es
// gratis, no pide llave y conoce los números de calle, que a OpenStreetMap le faltan en la CDMX.
// Solo se usa al buscar una dirección con número o al acomodar un pin, y con calma: el teléfono lo
// limita si se le pide mucho. Si falla, la app sigue igual sin la dirección.

import * as Location from 'expo-location';
import { distancia } from '../motor/geo';
import type { Punto } from '../motor/tipos';
import type { Lugar } from './servicios';

/** Solo la zona metropolitana: una calle con el mismo nombre en otro estado no sirve. */
const enZona = (p: Punto) => p.latitude > 19.05 && p.latitude < 19.95 && p.longitude > -99.45 && p.longitude < -98.75;

const conTope = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);

/** Calle y colonia de un punto, o `null` si no se pudo saber. */
export async function direccionDe(p: Punto): Promise<{ calle: string; numero: string; zona: string } | null> {
  const r = await conTope(Location.reverseGeocodeAsync({ latitude: p.latitude, longitude: p.longitude }), 4000);
  const d = r?.[0];
  if (!d) return null;
  const calle = d.street ?? d.name ?? '';
  const zona = [d.district, d.city].filter((x, i, a): x is string => !!x && x !== calle && a.indexOf(x) === i).join(', ');
  return calle || zona ? { calle, numero: d.street ? (d.streetNumber ?? '') : '', zona } : null;
}

export async function textoDireccion(p: Punto): Promise<string> {
  const d = await direccionDe(p);
  return d ? [[d.calle, d.numero].filter(Boolean).join(' '), d.zona].filter(Boolean).join(', ') : '';
}

/** ¿Parece una dirección con número? ("Insurgentes Sur 1234"). */
export const traeNumero = (texto: string) => /[a-záéíóúñ]{3}.*\d/i.test(texto.trim());

const simple = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const palabras = (t: string) => simple(t).split(/[^a-z0-9ñ]+/);
/**
 * Si el teléfono no conoce la calle, devuelve el centro de la ciudad sin avisar. Por eso la calle que
 * hay en ese punto debe tener alguna palabra de lo que se buscó.
 */
const mismaCalle = (calle: string, texto: string) => {
  const buscadas = palabras(texto);
  const suyas = palabras(calle).filter((p) => p.length > 3 && !['calle', 'avenida', 'cerrada', 'privada', 'calzada'].includes(p));
  return suyas.length === 0 || suyas.some((p) => buscadas.includes(p));
};

const CENTRO: Punto = { latitude: 19.4326, longitude: -99.1332 };

/** Respaldo del buscador: lo que el teléfono encuentre con ese texto. Lanza error si no encontró nada. */
export async function buscarEnTelefono(texto: string): Promise<Lugar[]> {
  for (const final of ['Ciudad de México, México', 'Estado de México, México']) {
    const r = await conTope(Location.geocodeAsync(`${texto.trim()}, ${final}`), 5000);
    const punto = r?.find(enZona);
    if (!punto) continue;
    const { latitude, longitude } = punto;
    const d = await direccionDe({ latitude, longitude });
    // Lo que no conoce lo manda al centro de la ciudad
    if (distancia(CENTRO, punto) < 800 && !(d?.calle && mismaCalle(d.calle, texto))) continue;
    const detalle = [[d?.calle, d?.numero].filter(Boolean).join(' '), d?.zona].filter(Boolean).join(', ');
    return [{ latitude, longitude, nombre: texto.trim(), detalle: ['Aproximado', detalle].filter(Boolean).join(' · ') }];
  }
  throw new Error('Sin resultados');
}

/** La dirección escrita, ubicada con su número. `null` si no se encontró en la ciudad. */
export async function buscarDireccion(texto: string): Promise<Lugar | null> {
  if (!traeNumero(texto)) return null;
  for (const final of ['Ciudad de México, México', 'Estado de México, México']) {
    const r = await conTope(Location.geocodeAsync(`${texto.trim()}, ${final}`), 5000);
    const punto = r?.find(enZona);
    if (!punto) continue;
    const { latitude, longitude } = punto;
    const d = await direccionDe({ latitude, longitude });
    if (!d?.calle || !mismaCalle(d.calle, texto)) continue;
    const exacta = !!d.numero && palabras(texto).includes(simple(d.numero));
    return {
      latitude,
      longitude,
      nombre: [d.calle, d.numero].filter(Boolean).join(' '),
      detalle: exacta ? d.zona : ['Aproximado', d.zona].filter(Boolean).join(' · '),
    };
  }
  return null;
}
