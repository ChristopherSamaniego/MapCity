// Captura de GPS → detector → eventos guardados.
// Dos modos:
//  - Segundo plano (compilación propia de la app): sigue midiendo con la pantalla apagada
//    o en otra app (Waze, Maps, música...). En Android muestra una notificación fija.
//  - Primer plano (Expo Go o si el usuario no da permiso "siempre"): solo con la app abierta.
// Este archivo debe importarse al arrancar (index.ts): la tarea tiene que registrarse
// antes de que el sistema la despierte.

import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { agregarEventos, agregarParadas, cargarAjustes } from './datos/almacen';
import { avisarCircula } from './datos/circula';
import { guardarFlujo, registrarFlujo, subirFlujo } from './datos/flujo';
import * as osm from './datos/osm';
import { subirPendientes } from './datos/sincronizacion';
import { Detector, Muestra } from './motor/detector';
import { MedidorFlujo } from './motor/flujo';
import { Evento } from './motor/tipos';

const TAREA = 'mapcity-captura-gps';

let detector: Detector | null = null;
let medidor: MedidorFlujo | null = null; // qué tan rápido avanza cada calle
let ultimaSubida = 0;
const oyentes = new Set<(ev: Evento[]) => void>();

export function alDetectar(fn: (ev: Evento[]) => void): () => void {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}

export const aMuestra = (loc: Location.LocationObject): Muestra => ({
  latitude: loc.coords.latitude,
  longitude: loc.coords.longitude,
  t: loc.timestamp, // hora del GPS
  velocidad: loc.coords.speed,
  rumbo: loc.coords.heading,
});

export function rumboDetector(): number | null {
  return detector?.rumboActual ?? null;
}

const PRECISION_MAX = 50; // m: lecturas peores (rebote entre edificios, túnel) darían paradas y pases falsos

/** Pasa muestras por el detector y guarda lo que salga. */
export async function procesar(locs: Location.LocationObject[]): Promise<void> {
  detector ??= new Detector(osm.cercanos);
  medidor ??= new MedidorFlujo();
  const orden = locs
    .filter((l) => l.coords.accuracy == null || l.coords.accuracy <= PRECISION_MAX)
    .sort((a, b) => a.timestamp - b.timestamp);
  const eventos = orden.flatMap((l) => detector!.procesar(aMuestra(l)));
  const paradas = detector.tomarParadas();
  const flujo = orden.flatMap((l) => medidor!.procesar(aMuestra(l)));
  if (flujo.length) await registrarFlujo(flujo);
  if (eventos.length) await agregarEventos(eventos);
  if (paradas.length) await agregarParadas(paradas);
  if (eventos.length || paradas.length) oyentes.forEach((fn) => fn(eventos));
  // También sube desde segundo plano, a lo mucho cada 2 minutos
  if (Date.now() - ultimaSubida > 120000) {
    ultimaSubida = Date.now();
    subirPendientes();
    cargarAjustes().then((a) => (a.flujo ? subirFlujo() : undefined));
    avisarCircula().catch(() => undefined); // la contingencia puede cambiar a medio viaje
  }
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TAREA, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  await procesar(data.locations);
});

export type Modo = 'fondo' | 'primer_plano';

/** Intenta el modo en segundo plano; si no se puede, devuelve 'primer_plano'. */
export async function iniciarCaptura(): Promise<Modo> {
  detector = new Detector(osm.cercanos);
  medidor = new MedidorFlujo();
  try {
    const { status } = await Location.requestBackgroundPermissionsAsync();
    if (status !== 'granted') return 'primer_plano';
    await Location.startLocationUpdatesAsync(TAREA, {
      accuracy: Location.Accuracy.BestForNavigation,
      timeInterval: 1000,
      distanceInterval: 0,
      activityType: Location.ActivityType.AutomotiveNavigation,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'MapCity está midiendo semáforos',
        notificationBody: 'Medición anónima. Abre la app para terminar.',
        notificationColor: '#d4558c',
      },
    });
    return 'fondo';
  } catch {
    // Expo Go no permite tareas en segundo plano
    return 'primer_plano';
  }
}

export async function detenerCaptura(): Promise<void> {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TAREA)) await Location.stopLocationUpdatesAsync(TAREA);
  } catch {
    // no estaba activa
  }
  detector = null;
  medidor = null; // con él se van los últimos 500 m: nadie sabe a dónde llegaste
  guardarFlujo();
  subirPendientes();
}

export async function capturaActiva(): Promise<boolean> {
  try {
    return await Location.hasStartedLocationUpdatesAsync(TAREA);
  } catch {
    return false;
  }
}
