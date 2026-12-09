// Guarda y comparte lo que miden los teléfonos sobre el tráfico (ver src/motor/flujo.ts).
//  - Lo tuyo se queda en el teléfono y sirve desde el primer viaje, sin internet ni otros usuarios.
//  - Al servidor solo sube cuadro, dirección, hora y velocidad (si está encendido en Ajustes).
//  - Del servidor baja lo de todos: lo de hace unos minutos y lo habitual a cada hora.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { type BuscarFlujo, CUADRO, type DatoFlujo, franja, piezasDe } from '../motor/flujo';
import type { Linea } from '../nav/geometria';
import { rpc } from './baches';
import { servidorConfigurado } from './servidor';

const K_LOCAL = 'mapcity:flujo:v1';
const K_PENDIENTES = 'mapcity:flujo-pendientes:v1';
const MAX_LOCAL = 12000; // cuadros por hora que se recuerdan (los más viejos se olvidan)
const MAX_PENDIENTES = 2000;
const LOTE = 300;
const GUARDAR_CADA = 60000;

// ---------- Lo tuyo ----------
const local = new Map<string, [n: number, pausa: number]>(); // "i,j,dir,H8" → veces y s por metro
let cargado: Promise<void> | null = null;
let pendientes: DatoFlujo[] = [];
let ultimoGuardado = 0;
let subiendo = false;

export const cargarFlujo = () =>
  (cargado ??= AsyncStorage.multiGet([K_LOCAL, K_PENDIENTES])
    .then(([[, a], [, b]]) => {
      for (const [k, v] of JSON.parse(a ?? '[]') as [string, [number, number]][]) if (!local.has(k)) local.set(k, v);
      pendientes = [...(JSON.parse(b ?? '[]') as DatoFlujo[]), ...pendientes];
    })
    .catch(() => undefined));

const guardarPendientes = () => AsyncStorage.setItem(K_PENDIENTES, JSON.stringify(pendientes)).catch(() => undefined);

export async function registrarFlujo(datos: DatoFlujo[]): Promise<void> {
  if (!datos.length) return;
  await cargarFlujo();
  for (const d of datos) {
    const k = `${d.i},${d.j},${d.dir},${franja(new Date(d.t))}`;
    const [n, pausa] = local.get(k) ?? [0, 0];
    const peso = Math.min(n, 10); // lo reciente cuenta más
    local.delete(k); // al volver a entrar queda al final: es el más nuevo
    local.set(k, [n + 1, (pausa * peso + 1 / Math.max(0.3, d.vel)) / (peso + 1)]);
  }
  while (local.size > MAX_LOCAL) local.delete(local.keys().next().value!);
  pendientes = [...pendientes, ...datos].slice(-MAX_PENDIENTES);
  if (Date.now() - ultimoGuardado < GUARDAR_CADA) return;
  await guardarFlujo();
}

/** Escribe en el teléfono lo que aún está en memoria. */
export async function guardarFlujo(): Promise<void> {
  if (!cargado) return;
  await cargado;
  ultimoGuardado = Date.now();
  const filas = [...local].map(([k, [n, p]]) => [k, [n, Math.round(p * 1000) / 1000]]);
  await AsyncStorage.setItem(K_LOCAL, JSON.stringify(filas)).catch(() => undefined);
  if (!subiendo) await guardarPendientes();
}

/** Borra lo aprendido y lo que falta por subir. */
export async function olvidarPendientes(): Promise<void> {
  await cargarFlujo();
  pendientes = [];
  await guardarPendientes();
}

// ---------- Lo de todos ----------
let sinServidor = false; // el servidor aún no tiene estas funciones: no insistir en esta sesión
const noExiste = (e: unknown) => e instanceof Error && / 404$/.test(e.message);

export async function subirFlujo(): Promise<void> {
  if (!servidorConfigurado || sinServidor || subiendo) return;
  subiendo = true;
  try {
    await cargarFlujo();
    while (pendientes.length) {
      const lote = pendientes.slice(0, LOTE);
      await rpc<number>('subir_flujo', { datos: lote.map((d) => ({ ...d, t: new Date(d.t).toISOString() })) });
      const subidos = new Set(lote);
      pendientes = pendientes.filter((d) => !subidos.has(d));
      await guardarPendientes();
    }
  } catch (e) {
    sinServidor = noExiste(e); // si fue por la conexión, se reintenta en la siguiente vuelta
  } finally {
    subiendo = false;
  }
}

const ZONA = 0.05; // grados
const VIGENCIA_ZONA = 3 * 60000;
const MAX_ZONAS = 12;
const VIVO = 10 * 60000; // después de esto, lo bajado ya no es "de este momento"
const FUTURO_VIVO = 30 * 60000; // lo de ahora dice algo de la próxima media hora, no de más tarde
const vivos = new Map<string, { v: number; t: number }>(); // "i,j,dir"
const deTodos = new Map<string, number>(); // "i,j,dir,H8" → m/s
const zonas = new Map<string, number>();

/** Baja el tráfico de las zonas por las que pasa la línea. true si llegó algo. */
export async function actualizarFlujo(linea: Linea): Promise<boolean> {
  await cargarFlujo();
  if (!servidorConfigurado || sinServidor) return false;
  const faltan = new Set<string>();
  for (const { i, j } of piezasDe(linea)) {
    const k = `${Math.floor((i * CUADRO) / ZONA)}:${Math.floor((j * CUADRO) / ZONA)}`;
    if (Date.now() - (zonas.get(k) ?? 0) > VIGENCIA_ZONA) faltan.add(k);
  }
  const llego = await Promise.all(
    [...faltan].slice(0, MAX_ZONAS).map(async (k) => {
      const [a, b] = k.split(':').map(Number);
      zonas.set(k, Date.now());
      try {
        const filas = await rpc<[number, number, number, string, number][]>('flujo_en', {
          sur: a * ZONA,
          oeste: b * ZONA,
          norte: (a + 1) * ZONA,
          este: (b + 1) * ZONA,
        });
        for (const [i, j, dir, f, v] of filas)
          if (f === 'vivo') vivos.set(`${i},${j},${dir}`, { v, t: Date.now() });
          else deTodos.set(`${i},${j},${dir},${f}`, v);
        return filas.length > 0;
      } catch (e) {
        zonas.delete(k);
        sinServidor ||= noExiste(e);
        return false;
      }
    }),
  );
  return llego.some(Boolean);
}

const HORA = 3600e3;
/** Lo mejor que se sabe de un cuadro, hacia esa dirección y a esa hora. */
export const buscarFlujo: BuscarFlujo = (i, j, dir, cuando) => {
  const ahora = Date.now();
  const t = cuando.getTime();
  const franjas = [t, t - HORA, t + HORA].map((x) => franja(new Date(x)));
  // La calle puede quedar en el límite entre dos direcciones
  for (const d of [dir, (dir + 1) % 8, (dir + 7) % 8]) {
    const k = `${i},${j},${d}`;
    const vivo = vivos.get(k);
    if (vivo && ahora - vivo.t < VIVO && Math.abs(t - ahora) < FUTURO_VIVO) return { v: vivo.v, fuente: 'vivo' };
    const todos = deTodos.get(`${k},${franjas[0]}`);
    if (todos) return { v: todos, fuente: 'todos' };
    for (const f of franjas) {
      const mio = local.get(`${k},${f}`);
      if (mio) return { v: 1 / mio[1], fuente: 'tuyo' };
    }
  }
  return null;
};
