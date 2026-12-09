// Resumen semanal de tus viajes: kilómetros, tiempo detenido en semáforos y en total.
// Solo números por viaje, en el teléfono (nunca el recorrido ni el lugar).

import AsyncStorage from '@react-native-async-storage/async-storage';

const K = 'mapcity:estadisticas:v1';
const DIAS_GUARDADOS = 60;
const SEMANA = 7 * 86400000;

export interface ViajeMedido {
  t: number; // inicio (ms epoch)
  km: number;
  minutos: number;
  minSemaforo: number;
  minDetenido: number;
  semaforos: number;
}

export interface Semana {
  viajes: number;
  km: number;
  minutos: number;
  minSemaforo: number;
  minDetenido: number;
  semaforos: number;
  /** Cambio de minutos en semáforos contra la semana anterior (null si no hubo viajes antes). */
  cambioSemaforo: number | null;
}

export async function cargarMedidos(): Promise<ViajeMedido[]> {
  try {
    const raw = await AsyncStorage.getItem(K);
    return raw ? (JSON.parse(raw) as ViajeMedido[]) : [];
  } catch {
    return [];
  }
}

export async function guardarMedido(v: ViajeMedido): Promise<ViajeMedido[]> {
  const desde = Date.now() - DIAS_GUARDADOS * 86400000;
  const todos = [...(await cargarMedidos()).filter((x) => x.t >= desde), v];
  await AsyncStorage.setItem(K, JSON.stringify(todos));
  return todos;
}

export const borrarMedidos = () => AsyncStorage.removeItem(K);

const sumar = (xs: ViajeMedido[]) =>
  xs.reduce(
    (s, v) => ({
      viajes: s.viajes + 1,
      km: s.km + v.km,
      minutos: s.minutos + v.minutos,
      minSemaforo: s.minSemaforo + v.minSemaforo,
      minDetenido: s.minDetenido + v.minDetenido,
      semaforos: s.semaforos + v.semaforos,
    }),
    { viajes: 0, km: 0, minutos: 0, minSemaforo: 0, minDetenido: 0, semaforos: 0 },
  );

/** Los últimos 7 días (y la comparación con los 7 anteriores). */
export function resumenSemana(xs: ViajeMedido[], ahora = Date.now()): Semana | null {
  const esta = xs.filter((v) => v.t > ahora - SEMANA && v.t <= ahora);
  if (!esta.length) return null;
  const antes = xs.filter((v) => v.t > ahora - 2 * SEMANA && v.t <= ahora - SEMANA);
  const s = sumar(esta);
  return { ...s, cambioSemaforo: antes.length ? s.minSemaforo - sumar(antes).minSemaforo : null };
}

const minutos = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${Math.round(m)} min`);

export function textoSemana(s: Semana): string {
  const km = s.km >= 10 ? Math.round(s.km) : Math.round(s.km * 10) / 10;
  let t = `Esta semana: ${s.viajes} ${s.viajes === 1 ? 'viaje' : 'viajes'} · ${km} km · ${minutos(s.minSemaforo)} en semáforos`;
  if (s.cambioSemaforo != null && Math.abs(s.cambioSemaforo) >= 2)
    t += s.cambioSemaforo < 0 ? ` (${Math.round(-s.cambioSemaforo)} min menos que la anterior)` : ` (${Math.round(s.cambioSemaforo)} min más que la anterior)`;
  return t;
}

/** Texto largo para el detalle (al tocar la nota). */
export function detalleSemana(s: Semana): string {
  const pctSem = s.minutos > 0 ? Math.round((s.minSemaforo / s.minutos) * 100) : 0;
  return [
    `${s.viajes} ${s.viajes === 1 ? 'viaje' : 'viajes'} · ${Math.round(s.km * 10) / 10} km · ${minutos(s.minutos)} manejando`,
    `${minutos(s.minSemaforo)} esperando en semáforos (${pctSem}% del tiempo) · pasaste ${s.semaforos}`,
    `${minutos(s.minDetenido)} detenido en total (semáforos y tráfico)`,
  ].join('\n');
}
