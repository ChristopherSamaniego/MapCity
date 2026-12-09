// Casa, Trabajo y búsquedas recientes: solo en el teléfono, nunca se suben al servidor.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { distancia } from '../motor/geo';
import type { Lugar } from '../nav/servicios';

const K_FIJOS = 'mapcity:lugares-fijos:v1';
const K_RECIENTES = 'mapcity:recientes:v1';
const MAX_RECIENTES = 8;

export type Fijo = 'casa' | 'trabajo';
export type Fijos = Partial<Record<Fijo, Lugar>>;

export const NOMBRE_FIJO: Record<Fijo, string> = { casa: 'Casa', trabajo: 'Trabajo' };

async function leer<T>(k: string, porOmision: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : porOmision;
  } catch {
    return porOmision;
  }
}

export const cargarFijos = () => leer<Fijos>(K_FIJOS, {});

export async function guardarFijo(tipo: Fijo, l: Lugar | null): Promise<Fijos> {
  const f = await cargarFijos();
  if (l) f[tipo] = { latitude: l.latitude, longitude: l.longitude, nombre: l.nombre, detalle: l.detalle };
  else delete f[tipo];
  await AsyncStorage.setItem(K_FIJOS, JSON.stringify(f));
  return f;
}

export const cargarRecientes = () => leer<Lugar[]>(K_RECIENTES, []);

/** Pone el lugar al principio de los recientes (sin repetir uno que esté casi en el mismo punto). */
export function conReciente(lista: Lugar[], l: Lugar): Lugar[] {
  const limpio: Lugar = { latitude: l.latitude, longitude: l.longitude, nombre: l.nombre, detalle: l.detalle };
  return [limpio, ...lista.filter((x) => distancia(x, l) > 60)].slice(0, MAX_RECIENTES);
}

export async function agregarReciente(l: Lugar): Promise<void> {
  // Un punto tocado en el mapa no es una búsqueda: no se guarda
  if (l.nombre === 'Punto en el mapa') return;
  const lista = await cargarRecientes();
  await AsyncStorage.setItem(K_RECIENTES, JSON.stringify(conReciente(lista, l)));
}

export const borrarRecientes = () => AsyncStorage.removeItem(K_RECIENTES);
