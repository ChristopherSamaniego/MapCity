// Precios del día de las gasolineras: la función `gasolina` de Supabase baja la lista de la CRE
// (como mucho cada 3 horas). Aquí se guarda la última copia en el teléfono para tenerla al abrir la
// app sin conexión, y se pide de nuevo si tiene más de 3 horas.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { aplicarPrecios, PreciosDelDia } from './servicios';

const URL_BASE = process.env.EXPO_PUBLIC_SUPABASE_URL;
const LLAVE = process.env.EXPO_PUBLIC_SUPABASE_KEY;
const K_PRECIOS = 'mapcity:precios-gas';
const VIGENCIA_MS = 3 * 60 * 60 * 1000;

let ultimaConsulta = 0;

/** Precios guardados en el teléfono. true si cambiaron los que se muestran. */
export async function cargarPreciosGuardados(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(K_PRECIOS);
    return raw ? aplicarPrecios(JSON.parse(raw) as PreciosDelDia) : false;
  } catch {
    return false;
  }
}

/** Pide los precios del día al servidor (si hace más de 3 h). true si cambiaron los que se muestran. */
export async function actualizarPreciosGas(): Promise<boolean> {
  if (!URL_BASE || !LLAVE || Date.now() - ultimaConsulta < VIGENCIA_MS) return false;
  ultimaConsulta = Date.now();
  const control = new AbortController();
  const t = setTimeout(() => control.abort(), 20000);
  try {
    const r = await fetch(`${URL_BASE}/functions/v1/gasolina`, { headers: { apikey: LLAVE }, signal: control.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = (await r.json()) as PreciosDelDia;
    const cambio = aplicarPrecios(d);
    if (cambio) await AsyncStorage.setItem(K_PRECIOS, JSON.stringify(d));
    return cambio;
  } catch {
    ultimaConsulta = 0; // sin red o servidor caído: se reintenta la próxima vez
    return false;
  } finally {
    clearTimeout(t);
  }
}
