// Guardado local en el teléfono. Solo se guardan eventos (semáforo, sentido, hora,
// distancia), nunca el recorrido completo del usuario.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Evento, ParadaLibre } from '../motor/tipos';
import { Holograma } from '../motor/hoyNoCircula';
import type { DisenoCoche } from '../mapa/disenos';

const K_EVENTOS = 'mapcity:eventos:v1';
const K_PENDIENTES = 'mapcity:pendientes:v1'; // aún no subidos al servidor
const K_AJUSTES = 'mapcity:ajustes:v1';
const MAX_EVENTOS = 5000;

/**
 * Voz al manejar. silencio: nada; alertas: solo peligros, cámaras y velocidad; todo: además las
 * indicaciones de ruta y lo del camino (topes, tianguis, marchas). La voz de los semáforos es aparte.
 */
export type ModoVoz = 'silencio' | 'alertas' | 'todo';

export interface Ajustes {
  voz: boolean; // avisos por voz (opcional, apagado por defecto)
  autoManejo: boolean; // activar el modo manejo solo al detectar que vas en coche
  modoVoz: ModoVoz; // cuánto habla al manejar (por defecto, todo)
  camaras: boolean; // aviso por voz de cámaras de fotocívicas adelante
  peligro: boolean; // aviso por voz de cruces con muchos accidentes
  velocidad: boolean; // aviso por voz al rebasar el límite (vías primarias y zonas escolares)
  camino: boolean; // aviso por voz de topes, tianguis y encharcamientos (con lluvia)
  noche: boolean; // mapa oscuro automático de noche
  calles: boolean; // pintar en el mapa el tráfico que miden los teléfonos con MapCity
  trafico: boolean; // iPhone: tráfico en vivo sobre el mapa (cambia el fondo por el mapa de Apple)
  vista3d: boolean; // al manejar: mapa inclinado con edificios en 3D (si no, plano y sin edificios)
  placa: number | null; // último dígito de la placa (Hoy No Circula)
  holograma: Holograma | null;
  combustible: 'regular' | 'premium' | 'diesel'; // el que carga: precios y "más barata cerca"
  rendimiento: number; // km por litro de tu auto (costo estimado del viaje)
  baches: boolean; // detectar baches con el acelerómetro al manejar (anónimo) y avisar de los confirmados
  flujo: boolean; // compartir (anónimo) qué tan rápido avanza cada calle, para el tráfico de todos
  robos: boolean; // zonas con robos a automovilistas (datos FGJ); apagado por defecto
  arranque: boolean; // decir "ya está en verde" si sigues detenido (opcional, como la voz de semáforos)
  vehiculo: 'auto' | 'moto';
  cocheDiseno: DisenoCoche; // cómo se ve tu coche en el mapa
  cocheColor: string;
  choque: boolean; // detectar un posible choque y ofrecer pedir ayuda
  contacto: string | null; // teléfono de un contacto de emergencia (SMS con tu ubicación)
  frecuentes: boolean; // recordar viajes de siempre (solo en el teléfono) y avisar la hora de salir
  avisoNoche: boolean; // notificación la noche anterior si no circulas, y del periodo de verificación
}

export const AJUSTES_INICIALES: Ajustes = {
  voz: false,
  autoManejo: true,
  modoVoz: 'todo',
  camaras: true,
  peligro: true,
  velocidad: true,
  camino: true,
  noche: true,
  calles: true,
  trafico: false,
  vista3d: true,
  placa: null,
  holograma: null,
  combustible: 'regular',
  rendimiento: 12,
  baches: true,
  flujo: true,
  robos: false,
  arranque: false,
  vehiculo: 'auto',
  cocheDiseno: 'sedan',
  cocheColor: '#d4558c',
  choque: true,
  contacto: null,
  frecuentes: true,
  avisoNoche: true,
};

async function leer<T>(k: string, defecto: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : defecto;
  } catch {
    return defecto;
  }
}

// Las escrituras se hacen en fila: la tarea en segundo plano y la pantalla pueden escribir a la vez
let cola: Promise<unknown> = Promise.resolve();
function enFila<T>(fn: () => Promise<T>): Promise<T> {
  const p = cola.then(fn, fn);
  cola = p.catch(() => undefined);
  return p;
}

export const cargarEventos = () => leer<Evento[]>(K_EVENTOS, []);
export const cargarPendientes = () => leer<Evento[]>(K_PENDIENTES, []);

/** Guarda eventos nuevos (y los marca como pendientes de subir). */
export function agregarEventos(nuevos: Evento[]): Promise<void> {
  return enFila(async () => {
    const [ev, pend] = await Promise.all([cargarEventos(), cargarPendientes()]);
    await AsyncStorage.multiSet([
      [K_EVENTOS, JSON.stringify([...ev, ...nuevos].slice(-MAX_EVENTOS))],
      [K_PENDIENTES, JSON.stringify([...pend, ...nuevos].slice(-MAX_EVENTOS))],
    ]);
  });
}

/** Quita de pendientes los primeros `n` (ya subidos). */
export function quitarPendientes(n: number): Promise<void> {
  return enFila(async () => {
    const pend = await cargarPendientes();
    await AsyncStorage.setItem(K_PENDIENTES, JSON.stringify(pend.slice(n)));
  });
}

// --- Paradas sin semáforo conocido (para descubrir semáforos) ---
const K_PARADAS = 'mapcity:paradas:v1';
const K_PARADAS_PEND = 'mapcity:paradas-pendientes:v1';
const MAX_PARADAS = 3000;

export const cargarParadas = () => leer<ParadaLibre[]>(K_PARADAS, []);
export const cargarParadasPendientes = () => leer<ParadaLibre[]>(K_PARADAS_PEND, []);

export function agregarParadas(nuevas: ParadaLibre[]): Promise<void> {
  return enFila(async () => {
    const [p, pend] = await Promise.all([cargarParadas(), cargarParadasPendientes()]);
    await AsyncStorage.multiSet([
      [K_PARADAS, JSON.stringify([...p, ...nuevas].slice(-MAX_PARADAS))],
      [K_PARADAS_PEND, JSON.stringify([...pend, ...nuevas].slice(-MAX_PARADAS))],
    ]);
  });
}

export function quitarParadasPendientes(n: number): Promise<void> {
  return enFila(async () => {
    const pend = await cargarParadasPendientes();
    await AsyncStorage.setItem(K_PARADAS_PEND, JSON.stringify(pend.slice(n)));
  });
}

// --- Semáforos que el usuario agregó a mano (ya registrados en el servidor) ---
const K_AGREGADOS = 'mapcity:semaforos-agregados:v1';
export interface SemaforoAgregado {
  id: number;
  lat: number;
  lon: number;
  marcas: number;
}
export const cargarAgregados = () => leer<SemaforoAgregado[]>(K_AGREGADOS, []);
export function guardarAgregado(s: SemaforoAgregado): Promise<void> {
  return enFila(async () => {
    const lista = (await cargarAgregados()).filter((x) => x.id !== s.id);
    await AsyncStorage.setItem(K_AGREGADOS, JSON.stringify([...lista, s].slice(-500)));
  });
}

export async function cargarAjustes(): Promise<Ajustes> {
  const g = await leer<Partial<Ajustes> & { vozRuta?: boolean; vozBreve?: boolean }>(K_AJUSTES, {});
  // Ajustes de antes de tener modos de voz
  if (!g.modoVoz && (g.vozRuta === false || g.vozBreve)) g.modoVoz = g.vozRuta === false ? 'alertas' : 'todo';
  delete g.vozRuta;
  delete g.vozBreve;
  return { ...AJUSTES_INICIALES, ...g };
}

export async function guardarAjustes(a: Ajustes): Promise<void> {
  await AsyncStorage.setItem(K_AJUSTES, JSON.stringify(a));
}
