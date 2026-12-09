// "Compartir mi llegada": crea un enlace (función `llegada` de Supabase) que muestra a dónde vas, tu hora
// estimada de llegada y tu posición mientras navegas. Solo se manda mientras compartes; al llegar se
// marca como terminado y el enlace caduca a los 30 min.

import { Punto } from '../motor/tipos';

const URL_BASE = process.env.EXPO_PUBLIC_SUPABASE_URL;
const LLAVE = process.env.EXPO_PUBLIC_SUPABASE_KEY;
const FUNCION = `${URL_BASE}/functions/v1/llegada`;
const CADA_MS = 30000;

export interface Compartido {
  id: string;
  token: string;
  url: string;
  destino: string;
}

async function llamar<T>(cuerpo: unknown): Promise<T> {
  const r = await fetch(FUNCION, {
    method: 'POST',
    headers: { apikey: LLAVE!, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const j = (await r.json()) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
  return j;
}

export const compartirDisponible = () => !!URL_BASE && !!LLAVE;

export async function crearCompartido(destino: string): Promise<Compartido> {
  const r = await llamar<{ id: string; token: string; url: string }>({ accion: 'crear', destino });
  return { ...r, destino };
}

let ultimo = 0;
/** Manda la posición como mucho cada 30 s (o ya, con `forzar`). */
export async function actualizarCompartido(
  c: Compartido,
  p: Punto,
  llegada: number,
  restante: number,
  forzar = false,
): Promise<void> {
  if (!forzar && Date.now() - ultimo < CADA_MS) return;
  ultimo = Date.now();
  try {
    await llamar({ accion: 'actualizar', id: c.id, token: c.token, lat: p.latitude, lon: p.longitude, llegada, restante });
  } catch {
    ultimo = 0; // sin señal: se reintenta en la siguiente lectura
  }
}

export async function terminarCompartido(c: Compartido): Promise<void> {
  try {
    await llamar({ accion: 'terminar', id: c.id, token: c.token });
  } catch {
    // si no hay señal, el enlace caduca solo a las 6 h
  }
}

export const mensajeCompartir = (c: Compartido) =>
  `Voy en camino a ${c.destino}. Aquí puedes ver a qué hora llego y por dónde voy: ${c.url}`;
