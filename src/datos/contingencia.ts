// Contingencia ambiental (Doble Hoy No Circula) en la ZMVM.
// Fuente: boletines oficiales de la CAMe en aire.cdmx.gob.mx. No hay API oficial: la función
// `contingencia` de Supabase lee el boletín más reciente (PDF) y devuelve las restricciones por día.
// Sin servidor configurado, se revisa directo la portada de aire.cdmx.gob.mx: así al menos se sabe
// si hay una contingencia activa, aunque no las terminaciones de placa.

import type { Holograma } from '../motor/hoyNoCircula';

export type HologramaHNC = '00' | '0' | '1' | '2';

export interface RestriccionContingencia {
  reglas: Partial<Record<HologramaHNC, number[]>>; // terminaciones de placa que NO circulan
  engomado: string | null;
  horario: string; // "5:00 a 22:00"
}

export interface Contingencia {
  activa: boolean;
  fase: 'I' | 'II' | null;
  contaminante: string | null;
  titulo: string | null;
  boletin: {
    numero: number;
    fecha: string | null;
    hora: string | null;
    url: string;
  } | null;
  restricciones: Record<string, RestriccionContingencia>; // por fecha AAAA-MM-DD
  error?: string;
}

const URL_BASE = process.env.EXPO_PUBLIC_SUPABASE_URL;
const LLAVE = process.env.EXPO_PUBLIC_SUPABASE_KEY;
const PORTADA = 'https://www.aire.cdmx.gob.mx/default.php';

async function conTiempo(url: string, init: RequestInit = {}, ms = 12000): Promise<Response> {
  const control = new AbortController();
  const t = setTimeout(() => control.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: control.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r;
  } finally {
    clearTimeout(t);
  }
}

/** Solo la portada: hay contingencia si enlaza un comunicado y su banner no dice que se suspendió. */
async function desdePortada(): Promise<Contingencia> {
  const html = await (await conTiempo(PORTADA)).text();
  const liga = html.match(/contingencias\/notas\/(comunicado(\d+)_\d+\.pdf)/i);
  const banner = html.match(/contingencias\/banners\/([^/'"]+)\/([^/'"]+)\/([^/'"]+)\/banner/i);
  const activa = !!liga && !!banner && !/SUSPEN/i.test(banner[3]);
  return {
    activa,
    fase: activa ? (/FASE ?2|FASEII/i.test(banner![1]) ? 'II' : 'I') : null,
    contaminante: banner ? banner[2].toLowerCase() : null,
    titulo: null,
    boletin: liga
      ? {
          numero: Number(liga[2]),
          fecha: null,
          hora: null,
          url: `https://www.aire.cdmx.gob.mx/contingencias/notas/${liga[1]}`,
        }
      : null,
    restricciones: {},
  };
}

/** Estado actual de la contingencia, o null si no se pudo consultar. */
export async function consultarContingencia(): Promise<Contingencia | null> {
  if (URL_BASE && LLAVE) {
    try {
      const r = await conTiempo(`${URL_BASE}/functions/v1/contingencia`, {
        headers: { apikey: LLAVE },
      });
      return (await r.json()) as Contingencia;
    } catch {
      // se intenta directo con la portada
    }
  }
  try {
    return await desdePortada();
  } catch {
    return null;
  }
}

/** Fecha local AAAA-MM-DD (el teléfono está en la hora de la CDMX). */
export const fechaClave = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Horas de inicio y fin de la restricción ("5:00 a 22:00" → [5, 22]). */
export function horasRestriccion(r: RestriccionContingencia): [number, number] {
  const m = r.horario.match(/(\d{1,2}):\d{2}\D+(\d{1,2}):\d{2}/);
  return m ? [Number(m[1]), Number(m[2])] : [5, 22];
}

/** ¿Este auto no circula según la restricción de contingencia de un día? */
export function restringidoPorContingencia(digito: number, holograma: Holograma, r: RestriccionContingencia): boolean {
  if (holograma === 'exento') return false;
  return r.reglas[holograma]?.includes(digito) ?? false;
}
