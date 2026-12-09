// Tus lugares (Casa, Trabajo y los que agregues) y búsquedas recientes: solo en el teléfono, nunca
// se suben al servidor.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { distancia } from '../motor/geo';
import { type Horario, horarioValido } from '../motor/horarios';
import type { Punto } from '../motor/tipos';
import type { Lugar } from '../nav/servicios';
import type { NombreIcono } from '../ui/iconos';

const K_FIJOS = 'mapcity:lugares-fijos:v1'; // versión anterior: solo Casa y Trabajo
const K_LUGARES = 'mapcity:lugares-guardados:v2';
const K_RECIENTES = 'mapcity:recientes:v1';
const MAX_RECIENTES = 8;

async function leer<T>(k: string, porOmision: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : porOmision;
  } catch {
    return porOmision;
  }
}

// ---------- Lugares guardados ----------

/** Figuras que se le pueden poner a un lugar (el nombre se sugiere al elegirla). */
export const FIGURAS = [
  { icono: 'casa', nombre: 'Casa' },
  { icono: 'trabajo', nombre: 'Trabajo' },
  { icono: 'estrella', nombre: 'Favorito' },
  { icono: 'corazon', nombre: 'Pareja' },
  { icono: 'persona', nombre: 'Familia' },
  { icono: 'escuela', nombre: 'Escuela' },
  { icono: 'gimnasio', nombre: 'Gimnasio' },
  { icono: 'compras', nombre: 'Súper' },
  { icono: 'comida', nombre: 'Comida' },
  { icono: 'cafe', nombre: 'Café' },
  { icono: 'hospital', nombre: 'Doctor' },
  { icono: 'mascota', nombre: 'Veterinario' },
  { icono: 'coche', nombre: 'Taller' },
  { icono: 'avion', nombre: 'Aeropuerto' },
  { icono: 'arbol', nombre: 'Parque' },
  { icono: 'pin', nombre: 'Lugar' },
] as const satisfies readonly { icono: NombreIcono; nombre: string }[];
export type Figura = (typeof FIGURAS)[number]['icono'];

export const COLORES_LUGAR = ['#d4558c', '#5b8fd6', '#4cb782', '#e0a447', '#a68fd8', '#e0805f', '#3fa7ad', '#8d8792'];

export interface LugarGuardado extends Lugar {
  id: string; // 'casa', 'trabajo' u otro
  icono: Figura;
  color: string;
  horario?: Horario; // "quiero llegar a las 9": avisa cuándo salir
}
export type Fijo = 'casa' | 'trabajo';
export const NOMBRE_FIJO: Record<Fijo, string> = { casa: 'Casa', trabajo: 'Trabajo' };
export const esFijo = (id: string): id is Fijo => id === 'casa' || id === 'trabajo';

/** Un lugar todavía sin guardar, con la figura y el color de costumbre. */
export function lugarNuevo(id: string, p: Punto): LugarGuardado {
  const base = { id, detalle: '', latitude: p.latitude, longitude: p.longitude };
  if (id === 'casa') return { ...base, nombre: 'Casa', icono: 'casa', color: COLORES_LUGAR[0] };
  if (id === 'trabajo') return { ...base, nombre: 'Trabajo', icono: 'trabajo', color: COLORES_LUGAR[1] };
  return { ...base, nombre: '', icono: 'estrella', color: COLORES_LUGAR[4] };
}

/** Agrega el lugar, o reemplaza el que tenga el mismo id. Casa y Trabajo siempre van primero. */
export function conLugar(lista: LugarGuardado[], l: LugarGuardado): LugarGuardado[] {
  const i = lista.findIndex((x) => x.id === l.id);
  const nueva = i < 0 ? [...lista, l] : lista.map((x) => (x.id === l.id ? l : x));
  const orden = (x: LugarGuardado) => (x.id === 'casa' ? 0 : x.id === 'trabajo' ? 1 : 2);
  return nueva.map((x, n) => ({ x, n })).sort((a, b) => orden(a.x) - orden(b.x) || a.n - b.n).map(({ x }) => x);
}
export const sinLugar = (lista: LugarGuardado[], id: string) => lista.filter((x) => x.id !== id);

/** El lugar guardado que está en ese punto (a menos de 25 m), si hay. */
export function lugarEn(lista: LugarGuardado[], p: Punto | null): LugarGuardado | null {
  if (!p) return null;
  const cerca = lista.map((l) => ({ l, d: distancia(l, p) })).filter((x) => x.d < 25);
  return cerca.sort((a, b) => a.d - b.d)[0]?.l ?? null;
}

/** Pasa la Casa y el Trabajo de la versión anterior al formato nuevo. */
export function migrarFijos(fijos: Partial<Record<Fijo, Lugar>>): LugarGuardado[] {
  let lista: LugarGuardado[] = [];
  for (const id of ['casa', 'trabajo'] as const) {
    const l = fijos[id];
    if (!l) continue;
    lista = conLugar(lista, { ...lugarNuevo(id, l), detalle: [l.nombre, l.detalle].filter(Boolean).join(', ') });
  }
  return lista;
}

const valido = (l: unknown): l is LugarGuardado => {
  const x = l as Partial<LugarGuardado> | null;
  return (
    !!x &&
    typeof x.id === 'string' &&
    typeof x.nombre === 'string' &&
    Number.isFinite(x.latitude) &&
    Number.isFinite(x.longitude) &&
    FIGURAS.some((f) => f.icono === x.icono)
  );
};

export async function cargarLugares(): Promise<LugarGuardado[]> {
  const guardados = await leer<unknown>(K_LUGARES, null);
  if (Array.isArray(guardados))
    return guardados.filter(valido).map((l) => (l.horario && !horarioValido(l.horario) ? { ...l, horario: undefined } : l));
  const migrados = migrarFijos(await leer<Partial<Record<Fijo, Lugar>>>(K_FIJOS, {}));
  if (migrados.length) {
    try {
      await guardarLugares(migrados);
      await AsyncStorage.removeItem(K_FIJOS);
    } catch {
      // se vuelve a intentar la próxima vez
    }
  }
  return migrados;
}
export const guardarLugares = (lista: LugarGuardado[]) => AsyncStorage.setItem(K_LUGARES, JSON.stringify(lista));

// ---------- Búsquedas recientes ----------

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
