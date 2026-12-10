// Pide rutas al servidor principal y, si no contesta, al de respaldo. Los dos son públicos y gratuitos:
// cualquiera puede caerse o frenar a la app. El de respaldo (FOSSGIS) pide máximo una consulta por segundo.

import { OSRM_BASES } from './urls';

const ENCABEZADOS = { 'User-Agent': 'MapCity/0.1' };
const ESPERA = 8000; // ms antes de probar con el otro
const DESCANSO = 5 * 60 * 1000; // ms que el que falló se deja para el final
const PAUSA = 1100; // ms entre consultas al de respaldo

const fallo = new Map<string, number>();
let turno: Promise<unknown> = Promise.resolve();

function esperarTurno(): Promise<void> {
  const listo = turno.then(() => undefined);
  turno = listo.then(() => new Promise((r) => setTimeout(r, PAUSA)));
  return listo;
}

/** Quién contesta primero: los que no han fallado hace poco. */
export function ordenServidores(bases: readonly string[], ahora = Date.now()): string[] {
  const descansa = (b: string) => Number(ahora - (fallo.get(b) ?? -Infinity) < DESCANSO);
  return [...bases].sort((a, b) => descansa(a) - descansa(b));
}

export async function traer(url: string, opciones: RequestInit = {}, espera = ESPERA): Promise<Response> {
  const control = new AbortController();
  const id = setTimeout(() => control.abort(), espera);
  try {
    return await fetch(url, { ...opciones, signal: control.signal });
  } finally {
    clearTimeout(id);
  }
}

/** Respuesta (JSON) del primer servidor que conteste. Que no haya ruta es una respuesta, no una falla. */
export async function pedirOsrm<T>(consulta: string): Promise<T> {
  let error: unknown;
  for (const base of ordenServidores(OSRM_BASES)) {
    try {
      if (base !== OSRM_BASES[0]) await esperarTurno();
      const r = await traer(`${base}/route/v1/driving/${consulta}`, { headers: ENCABEZADOS });
      if (r.status === 429 || r.status >= 500 || r.status === 403) throw new Error(`Ruta falló: ${r.status}`);
      const json = (await r.json()) as T;
      fallo.delete(base);
      return json;
    } catch (e) {
      fallo.set(base, Date.now());
      error = e;
    }
  }
  throw error;
}
