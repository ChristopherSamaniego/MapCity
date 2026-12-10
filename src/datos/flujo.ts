// Guarda y comparte lo que miden los teléfonos sobre el tráfico (ver src/motor/flujo.ts).
//  - Lo tuyo se queda en el teléfono y sirve desde el primer viaje, sin internet ni otros usuarios.
//  - Al servidor solo sube cuadro, dirección, hora y velocidad (si está encendido en Ajustes).
//  - Del servidor baja lo de todos: lo de hace unos minutos y lo habitual a cada hora.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { type BuscarFlujo, codigosCerca, CUADRO, type DatoFlujo, franja, leerCodigo, piezasDe } from '../motor/flujo';
import type { DatosCalles } from '../motor/calles';
import type { Region } from '../mapa';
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

type FilaFlujo = [i: number, j: number, dir: number, franja: string, v: number];
function guardarFilas(filas: FilaFlujo[]) {
  for (const [i, j, dir, f, v] of filas)
    if (f === 'vivo') vivos.set(`${i},${j},${dir}`, { v, t: Date.now() });
    else deTodos.set(`${i},${j},${dir},${f}`, v);
}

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
        const filas = await rpc<FilaFlujo[]>('flujo_en', {
          sur: a * ZONA,
          oeste: b * ZONA,
          norte: (a + 1) * ZONA,
          este: (b + 1) * ZONA,
        });
        guardarFilas(filas);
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

// ---------- Para pintar las calles del mapa ----------
const zonasMapa = new Map<string, number>();
let sinMapa = false; // el servidor aún no tiene flujo_mapa

/** Baja lo de este momento y lo de esta hora en lo que se ve del mapa. */
export async function actualizarFlujoMapa(r: Region): Promise<void> {
  await cargarFlujo();
  if (!servidorConfigurado || sinMapa) return;
  const de = (x: number) => Math.floor(x / ZONA);
  const faltan: [number, number][] = [];
  for (let a = de(r.latitude - r.latitudeDelta / 2); a <= de(r.latitude + r.latitudeDelta / 2); a++)
    for (let b = de(r.longitude - r.longitudeDelta / 2); b <= de(r.longitude + r.longitudeDelta / 2); b++)
      if (Date.now() - (zonasMapa.get(`${a}:${b}`) ?? 0) > VIGENCIA_ZONA) faltan.push([a, b]);
  await Promise.all(
    faltan.slice(0, MAX_ZONAS).map(async ([a, b]) => {
      const k = `${a}:${b}`;
      zonasMapa.set(k, Date.now());
      try {
        guardarFilas(await rpc<FilaFlujo[]>('flujo_mapa', { sur: a * ZONA, oeste: b * ZONA }));
      } catch (e) {
        zonasMapa.delete(k);
        sinMapa ||= noExiste(e);
      }
    }),
  );
}

/** Todo lo que se sabe de ahora, por cuadro ("i,j"): lo de este momento, lo de todos a esta hora y lo tuyo. */
export function flujoAhora(): DatosCalles {
  const ahora = Date.now();
  const res: DatosCalles = new Map();
  const poner = (i: string, j: string, dir: number, v: number, vivo = false) => {
    if (dir < 8) return; // de antes de anotar el carril
    const k = `${i},${j}`;
    const lista = res.get(k) ?? [];
    if (!lista.length) res.set(k, lista);
    const { oct, carril } = leerCodigo(dir);
    const ya = lista.find((x) => x.oct === oct && x.carril === carril);
    if (!ya) lista.push({ oct, carril, v, vivo });
  };
  for (const [k, x] of vivos)
    if (ahora - x.t < VIVO) {
      const [i, j, dir] = k.split(',');
      poner(i, j, Number(dir), x.v, true);
    }
  const f = franja(new Date(ahora));
  for (const [k, v] of deTodos)
    if (k.endsWith(`,${f}`)) {
      const [i, j, dir] = k.split(',');
      poner(i, j, Number(dir), v);
    }
  for (const cuando of [ahora, ahora - HORA, ahora + HORA]) {
    const fl = `,${franja(new Date(cuando))}`;
    for (const [k, x] of local)
      if (k.endsWith(fl)) {
        const [i, j, dir] = k.split(',');
        poner(i, j, Number(dir), 1 / x[1]);
      }
  }
  return res;
}

const HORA = 3600e3;
/** Lo mejor que se sabe de un cuadro, hacia esa dirección y a esa hora. */
export const buscarFlujo: BuscarFlujo = (i, j, dir, cuando) => {
  const ahora = Date.now();
  const t = cuando.getTime();
  const franjas = [t, t - HORA, t + HORA].map((x) => franja(new Date(x)));
  // La calle puede quedar en el límite entre dos direcciones o dos carriles
  for (const d of codigosCerca(dir)) {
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
