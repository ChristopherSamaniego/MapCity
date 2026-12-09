// Sube los datos propios y baja los de los demás usuarios:
//  - eventos de semáforos conocidos (por semáforo)
//  - paradas sin semáforo conocido (por zona), para descubrir semáforos que faltan

import { descubrir } from '../motor/descubridor';
import { distancia } from '../motor/geo';
import { Evento, ParadaLibre, Punto, Semaforo } from '../motor/tipos';
import {
  cargarAgregados,
  cargarParadasPendientes,
  cargarPendientes,
  guardarAgregado,
  quitarParadasPendientes,
  quitarPendientes,
} from './almacen';
import { hayAlto } from './camino';
import * as osm from './osm';
import {
  agregarSemaforoServidor,
  descargar,
  paradasEn,
  semaforosAgregadosEn,
  servidorConfigurado,
  subir,
  subirParadas,
} from './servidor';

const LOTE = 500;
const VIGENCIA = 2 * 60 * 1000; // ms antes de volver a bajar un semáforo
const VIGENCIA_ZONA = 5 * 60 * 1000; // ms antes de volver a bajar las paradas de una zona
const ZONA = 0.05; // grados (~5.5 km) por zona de paradas

const remotos = new Map<string, Evento[]>();
const bajadoEn = new Map<string, number>();
const paradasRemotas = new Map<string, ParadaLibre[]>();
const zonaBajadaEn = new Map<string, number>();
let eventosDescubiertos: Evento[] = [];
let subiendo = false;

export { servidorConfigurado };

async function subirCola<T>(
  cargar: () => Promise<T[]>,
  enviar: (lote: T[]) => Promise<number>,
  quitar: (n: number) => Promise<void>,
) {
  for (;;) {
    const lote = (await cargar()).slice(0, LOTE);
    if (!lote.length) return;
    await enviar(lote);
    await quitar(lote.length);
  }
}

export async function subirPendientes(): Promise<void> {
  if (!servidorConfigurado || subiendo) return;
  subiendo = true;
  try {
    await subirCola(cargarPendientes, subir, quitarPendientes);
    await subirCola(cargarParadasPendientes, subirParadas, quitarParadasPendientes);
  } catch {
    // sin conexión: se reintenta en la siguiente vuelta
  } finally {
    subiendo = false;
  }
}

/** Baja eventos de los semáforos indicados (si no se bajaron hace poco). Devuelve true si hubo cambios. */
export async function actualizarRemotos(ids: string[]): Promise<boolean> {
  if (!servidorConfigurado) return false;
  const ahora = Date.now();
  const faltan = ids
    .filter((id) => /^(osm|mly|ssc|usr)-/.test(id) && ahora - (bajadoEn.get(id) ?? 0) > VIGENCIA)
    .slice(0, 300);
  if (!faltan.length) return false;
  try {
    const eventos = await descargar(faltan);
    for (const id of faltan) {
      remotos.set(id, []);
      bajadoEn.set(id, ahora);
    }
    for (const e of eventos) remotos.get(e.semaforoId)?.push(e);
    return true;
  } catch {
    return false;
  }
}

/** Baja las paradas de todos en las zonas que cubren el rectángulo (máx. 4 zonas). */
export async function actualizarParadas(sur: number, oeste: number, norte: number, este: number): Promise<boolean> {
  if (!servidorConfigurado) return false;
  const ahora = Date.now();
  const zonas: [number, number][] = [];
  for (let i = Math.floor(sur / ZONA); i <= Math.floor(norte / ZONA); i++)
    for (let j = Math.floor(oeste / ZONA); j <= Math.floor(este / ZONA); j++) zonas.push([i, j]);
  let cambio = false;
  for (const [i, j] of zonas.slice(0, 4)) {
    const k = `${i}:${j}`;
    if (ahora - (zonaBajadaEn.get(k) ?? 0) < VIGENCIA_ZONA) continue;
    try {
      paradasRemotas.set(k, await paradasEn(i * ZONA, j * ZONA, (i + 1) * ZONA, (j + 1) * ZONA));
      zonaBajadaEn.set(k, ahora);
      cambio = true;
    } catch {
      // sin conexión
    }
  }
  return cambio;
}

// --- Semáforos agregados a mano por los usuarios ---
const agregadosZonaEn = new Map<string, number>();

/** Carga en el mapa los semáforos que este teléfono agregó (funciona sin internet). */
export async function cargarAgregadosLocales(): Promise<void> {
  osm.registrarAgregados(await cargarAgregados());
}

/** Baja los semáforos agregados por todos en las zonas del rectángulo (máx. 4 zonas). */
export async function actualizarAgregados(sur: number, oeste: number, norte: number, este: number): Promise<boolean> {
  if (!servidorConfigurado) return false;
  const ahora = Date.now();
  let cambio = false;
  const zonas: [number, number][] = [];
  for (let i = Math.floor(sur / ZONA); i <= Math.floor(norte / ZONA); i++)
    for (let j = Math.floor(oeste / ZONA); j <= Math.floor(este / ZONA); j++) zonas.push([i, j]);
  for (const [i, j] of zonas.slice(0, 4)) {
    const k = `${i}:${j}`;
    if (ahora - (agregadosZonaEn.get(k) ?? 0) < VIGENCIA_ZONA) continue;
    try {
      const lista = await semaforosAgregadosEn(i * ZONA, j * ZONA, (i + 1) * ZONA, (j + 1) * ZONA);
      agregadosZonaEn.set(k, ahora);
      if (lista.length) {
        osm.registrarAgregados(lista);
        cambio = true;
      }
    } catch {
      // sin conexión
    }
  }
  return cambio;
}

export type ResultadoAgregar =
  | { tipo: 'existe'; semaforo: Semaforo; distancia: number }
  | { tipo: 'agregado'; id: string; marcas: number }
  | { tipo: 'error'; mensaje: string };

/** Agrega un semáforo que falta en el punto `p` (si no hay ya uno conocido a menos de 12 m). */
export async function agregarSemaforo(p: Punto): Promise<ResultadoAgregar> {
  const cerca = osm
    .cercanos(p, 12)
    .filter((s) => s.tipo !== 'agregado')
    .sort((a, b) => distancia(p, a) - distancia(p, b))[0];
  if (cerca) return { tipo: 'existe', semaforo: cerca, distancia: distancia(p, cerca) };
  if (!servidorConfigurado) return { tipo: 'error', mensaje: 'La app no tiene servidor configurado' };
  try {
    const s = await agregarSemaforoServidor(p.latitude, p.longitude);
    await guardarAgregado(s);
    osm.registrarAgregados([s]);
    return { tipo: 'agregado', id: `usr-${s.id}`, marcas: s.marcas };
  } catch {
    return { tipo: 'error', mensaje: 'Sin conexión: intenta de nuevo en un momento' };
  }
}

/**
 * Corre el descubridor con las paradas propias y las de todos, y registra en el mapa
 * los semáforos encontrados. Devuelve los semáforos descubiertos.
 */
export function descubrirSemaforos(paradasLocales: ParadaLibre[]): Semaforo[] {
  const vistas = new Set<string>();
  const todas: ParadaLibre[] = [];
  for (const lista of [paradasLocales, ...paradasRemotas.values()])
    for (const p of lista) {
      const k = `${p.latitude}|${p.longitude}|${p.t}`;
      if (!vistas.has(k)) {
        vistas.add(k);
        todas.push(p);
      }
    }
  const d = descubrir(
    todas,
    (p, r) => osm.cercanos(p, r).filter((s) => s.tipo !== 'detectado'),
    (p) => hayAlto(p, 25),
  );
  osm.registrarDetectados(d.semaforos);
  eventosDescubiertos = d.eventos;
  return d.semaforos;
}

const clave = (e: Evento) => `${e.semaforoId}|${e.sector}|${e.tipo}|${e.t}`;

/** Une eventos propios, de otros usuarios y de semáforos descubiertos, sin duplicados. */
export function combinar(locales: Evento[]): Evento[] {
  const vistos = new Set<string>();
  const res: Evento[] = [];
  for (const lista of [locales, eventosDescubiertos, ...remotos.values()])
    for (const e of lista) {
      const k = clave(e);
      if (!vistos.has(k)) {
        vistos.add(k);
        res.push(e);
      }
    }
  return res;
}
