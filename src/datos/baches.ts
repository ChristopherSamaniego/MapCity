// Baches que detectan los teléfonos (ver src/motor/baches.ts). Solo se sube el punto del golpe y la
// hora, nunca el recorrido. El servidor junta los golpes a menos de 12 m y devuelve como bache los que
// se sintieron en al menos 2 días distintos (así un golpe suelto o una coladera no cuentan).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Capa } from './capa';
import { Punto } from '../motor/tipos';

const URL_BASE = process.env.EXPO_PUBLIC_SUPABASE_URL;
const LLAVE = process.env.EXPO_PUBLIC_SUPABASE_KEY;
const K_PENDIENTES = 'mapcity:baches-pendientes:v1';
const LOTE = 200;
const VIGENCIA_ZONA = 10 * 60 * 1000;

export interface Golpe extends Punto {
  t: number;
}
export interface Bache extends Punto {
  id: string;
  golpes: number;
  dias: number;
}

export async function rpc<T>(nombre: string, cuerpo: unknown): Promise<T> {
  const h: Record<string, string> = { apikey: LLAVE!, 'Content-Type': 'application/json' };
  if (LLAVE!.startsWith('eyJ')) h.Authorization = `Bearer ${LLAVE}`;
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${nombre}`, { method: 'POST', headers: h, body: JSON.stringify(cuerpo) });
  if (!r.ok) throw new Error(`${nombre}: ${r.status}`);
  return (await r.json()) as T;
}

let cola: Promise<unknown> = Promise.resolve();
const enFila = <T>(fn: () => Promise<T>): Promise<T> => {
  const p = cola.then(fn, fn);
  cola = p.catch(() => undefined);
  return p;
};
const leer = async (): Promise<Golpe[]> => {
  try {
    return JSON.parse((await AsyncStorage.getItem(K_PENDIENTES)) ?? '[]') as Golpe[];
  } catch {
    return [];
  }
};

/** Guarda un golpe para subirlo en la siguiente sincronización. */
export const guardarGolpe = (g: Golpe) =>
  enFila(async () => {
    const pend = await leer();
    await AsyncStorage.setItem(K_PENDIENTES, JSON.stringify([...pend, g].slice(-1000)));
  });

let subiendo = false;
export async function subirGolpes(): Promise<void> {
  if (!URL_BASE || !LLAVE || subiendo) return;
  subiendo = true;
  try {
    for (;;) {
      const lote = (await leer()).slice(0, LOTE);
      if (!lote.length) return;
      await rpc<number>('subir_baches', {
        golpes: lote.map((g) => ({ lat: g.latitude, lon: g.longitude, t: new Date(g.t).toISOString() })),
      });
      await enFila(async () => AsyncStorage.setItem(K_PENDIENTES, JSON.stringify((await leer()).slice(lote.length))));
    }
  } catch {
    // sin conexión: se reintenta en la siguiente vuelta
  } finally {
    subiendo = false;
  }
}

// ---------- Baches confirmados (de todos) ----------
const porId = new Map<string, Bache>();
let capa = new Capa<Bache>([]);
/** Capa con los baches confirmados bajados hasta ahora. */
export const capaBaches = () => capa;
const zonasBajadas = new Map<string, number>();

/** Baja los baches de una zona (máx. ~0.1°). Devuelve true si cambió la capa. */
export async function actualizarBaches(sur: number, oeste: number, norte: number, este: number): Promise<boolean> {
  if (!URL_BASE || !LLAVE || norte - sur > 0.3 || este - oeste > 0.3) return false;
  const clave = [sur, oeste, norte, este].map((x) => x.toFixed(2)).join(',');
  if (Date.now() - (zonasBajadas.get(clave) ?? 0) < VIGENCIA_ZONA) return false;
  zonasBajadas.set(clave, Date.now());
  try {
    const filas = await rpc<{ id: number; lat: number; lon: number; golpes: number; dias: number }[]>('baches_en', {
      sur,
      oeste,
      norte,
      este,
    });
    let cambio = false;
    for (const f of filas) {
      const id = `bache-${f.id}`;
      const previo = porId.get(id);
      if (previo && previo.golpes === f.golpes && previo.latitude === f.lat) continue;
      porId.set(id, { id, latitude: f.lat, longitude: f.lon, golpes: f.golpes, dias: f.dias });
      cambio = true;
    }
    if (cambio) capa = new Capa<Bache>([...porId.values()]);
    return cambio;
  } catch {
    zonasBajadas.delete(clave);
    return false;
  }
}
