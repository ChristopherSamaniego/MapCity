// "¿Dónde dejé el coche?": al terminar de manejar se guarda solo el punto donde te detuviste (en el
// teléfono, nunca en el servidor). Se borra cuando vuelves a manejar.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Punto } from '../motor/tipos';
import { infoLlegada } from './servicios';

const K = 'mapcity:estacionado:v1';

export interface Estacionado extends Punto {
  t: number; // ms epoch
  parquimetro: boolean; // la calle es zona de parquímetros
}

export async function guardarEstacionado(p: Punto, t = Date.now()): Promise<Estacionado> {
  const e: Estacionado = {
    latitude: p.latitude,
    longitude: p.longitude,
    t,
    parquimetro: infoLlegada(p).parquimetros,
  };
  await AsyncStorage.setItem(K, JSON.stringify(e));
  return e;
}

export async function cargarEstacionado(): Promise<Estacionado | null> {
  try {
    const raw = await AsyncStorage.getItem(K);
    const e = raw ? (JSON.parse(raw) as Estacionado) : null;
    // Más de 3 días: ya no sirve
    return e && Date.now() - e.t < 3 * 86400000 ? e : null;
  } catch {
    return null;
  }
}

export const borrarEstacionado = () => AsyncStorage.removeItem(K);

/** Teléfono de Locatel: dice si tu auto fue llevado al depósito (corralón). */
export const LOCATEL = '5556581111';
