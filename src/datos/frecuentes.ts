// Viajes de siempre: se guardan solo en el teléfono (destino, día y hora de salida; nunca el recorrido)
// y con ellos se programa un recordatorio local antes de la hora habitual de salida.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Rutina, rutinas, textoHora, ViajeHecho } from '../motor/rutinas';
import { distancia } from '../motor/geo';
import { Punto } from '../motor/tipos';

const K_VIAJES = 'mapcity:viajes-hechos:v1';
const K_AVISOS = 'mapcity:avisos-rutina:v1'; // ids de las notificaciones programadas y para qué rutinas
const MAX = 200;
const CANAL = 'rutinas';

export async function cargarViajes(): Promise<ViajeHecho[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(K_VIAJES)) ?? '[]') as ViajeHecho[];
  } catch {
    return [];
  }
}

export async function registrarViaje(destino: Punto, nombre: string | null, salida: Date): Promise<ViajeHecho[]> {
  const v: ViajeHecho = {
    latitude: destino.latitude,
    longitude: destino.longitude,
    nombre,
    dia: salida.getDay(),
    min: salida.getHours() * 60 + salida.getMinutes(),
    t: salida.getTime(),
  };
  const todos = [...(await cargarViajes()), v].slice(-MAX);
  await AsyncStorage.setItem(K_VIAJES, JSON.stringify(todos));
  return todos;
}

/** Al llegar navegando: guarda cuánto tardaste en ese viaje (para comparar con los de otros días). */
export async function completarViaje(t: number, dur: number, est: number): Promise<ViajeHecho[]> {
  const todos = await cargarViajes();
  const v = todos.find((x) => x.t === t);
  if (!v) return todos;
  v.dur = Math.round(dur);
  v.est = Math.round(est);
  await AsyncStorage.setItem(K_VIAJES, JSON.stringify(todos));
  return todos;
}

export const borrarViajes = () => AsyncStorage.multiRemove([K_VIAJES]);

// ---------- Recordatorios ----------

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const clave = (rs: Rutina[]) => rs.map((r) => `${r.nombre}|${r.min}|${r.dias.join('')}`).join(';');

/**
 * Programa un aviso semanal 10 min antes de la hora habitual de salida de tus 2 rutinas principales.
 * Solo pide permiso de notificaciones cuando ya hay una rutina (no al abrir la app).
 */
export async function programarAvisos(rs: Rutina[]): Promise<void> {
  const top = rs.slice(0, 2);
  const guardado = JSON.parse((await AsyncStorage.getItem(K_AVISOS)) ?? 'null') as {
    clave: string;
    ids: string[];
  } | null;
  if (guardado?.clave === clave(top)) return;
  for (const id of guardado?.ids ?? []) await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
  await AsyncStorage.setItem(K_AVISOS, JSON.stringify({ clave: '', ids: [] }));
  if (!top.length) return;

  let permiso = await Notifications.getPermissionsAsync();
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync(CANAL, {
      name: 'Hora de salir',
      // eslint-disable-next-line import/namespace -- se re-exporta con export *, el plugin de lint no lo sigue
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  if (!permiso.granted && permiso.canAskAgain) permiso = await Notifications.requestPermissionsAsync();
  if (!permiso.granted) return;

  const ids: string[] = [];
  for (const r of top) {
    const aviso = Math.max(0, r.min - 10);
    for (const dia of r.dias)
      ids.push(
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `¿Vas a ${r.nombre}?`,
            body: `Sueles salir a las ${textoHora(r.min)}. Abre MapCity para ver tu ruta de hoy: marchas, lluvia y semáforos.`,
            data: { rutina: { latitude: r.latitude, longitude: r.longitude, nombre: r.nombre } },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday: dia + 1, // 1 = domingo
            hour: Math.floor(aviso / 60),
            minute: aviso % 60,
            channelId: CANAL,
          },
        }),
      );
  }
  await AsyncStorage.setItem(K_AVISOS, JSON.stringify({ clave: clave(top), ids }));
}

// En fila: dos a la vez programarían los avisos dobles
let fila: Promise<unknown> = Promise.resolve();

/** `conHorario`: lugares con su propio aviso de "sal a tiempo" (para no avisar dos veces). */
export function actualizarRutinas(viajes: ViajeHecho[], avisar: boolean, conHorario: Punto[] = []): Promise<Rutina[]> {
  const rs = rutinas(viajes);
  const avisos = avisar ? rs.filter((r) => !conHorario.some((p) => distancia(p, r) < 300)) : [];
  // Sin permiso o sin soporte, la sugerencia sigue apareciendo en la app
  const p = fila.then(() => programarAvisos(avisos)).catch(() => undefined);
  fila = p;
  return p.then(() => rs);
}
