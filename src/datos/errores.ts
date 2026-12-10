// Qué falló en la app, para poder corregirlo. Se guarda en el teléfono y se manda al servidor sin nada que
// diga quién eres ni dónde estás: solo el error, la versión de la app y la del sistema.

import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { limpiar } from '../motor/errores';

const URL_BASE = process.env.EXPO_PUBLIC_SUPABASE_URL;
const LLAVE = process.env.EXPO_PUBLIC_SUPABASE_KEY;
const K = 'mapcity:errores:v1';
const MAX = 10;

export interface Falla {
  t: string;
  fatal: boolean;
  mensaje: string;
  pila: string;
  version: string;
  so: string;
}

let cola: Promise<unknown> = Promise.resolve();
const vistos = new Set<string>(); // el mismo error se manda una vez por sesión

const leer = async (): Promise<Falla[]> => {
  try {
    return JSON.parse((await AsyncStorage.getItem(K)) ?? '[]') as Falla[];
  } catch {
    return [];
  }
};

export function anotarFalla(error: unknown, fatal: boolean): void {
  const e = error instanceof Error ? error : new Error(String(error));
  const mensaje = limpiar(`${e.name}: ${e.message}`).slice(0, 300);
  if (vistos.has(mensaje)) return;
  vistos.add(mensaje);
  const falla: Falla = {
    t: new Date().toISOString(),
    fatal,
    mensaje,
    pila: limpiar(e.stack ?? '').slice(0, 2000),
    version: Constants.expoConfig?.version ?? '',
    so: `${Platform.OS} ${Platform.Version}`,
  };
  cola = cola
    .then(async () => AsyncStorage.setItem(K, JSON.stringify([...(await leer()), falla].slice(-MAX))))
    .catch(() => undefined);
}

/** Manda lo guardado (al abrir la app: si se cerró de golpe, en ese momento ya no alcanza). */
export function mandarFallas(): Promise<void> {
  const tarea = cola.then(async () => {
    const lista = await leer();
    if (!lista.length || !URL_BASE || !LLAVE) return;
    const headers: Record<string, string> = { apikey: LLAVE, 'Content-Type': 'application/json' };
    if (LLAVE.startsWith('eyJ')) headers.Authorization = `Bearer ${LLAVE}`;
    const r = await fetch(`${URL_BASE}/rest/v1/rpc/reportar_fallas`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ fallas: lista }),
    });
    if (r.ok) await AsyncStorage.removeItem(K);
  });
  cola = tarea.catch(() => undefined);
  return cola as Promise<void>;
}

/** Errores que nadie atrapó: se anotan antes de que el sistema cierre la app. */
export function vigilarFallas(): void {
  const previo = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error: unknown, fatal?: boolean) => {
    anotarFalla(error, !!fatal);
    // Se le da un momento a que se guarde
    if (fatal && !__DEV__) setTimeout(() => previo(error as Error, fatal), 500);
    else previo(error as Error, fatal);
  });
}
