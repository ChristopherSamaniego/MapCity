// Avisos de "sal ya para llegar a tiempo" (notificaciones del teléfono). Se reprograman al abrir la app.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { type Auto, motivoNoCircula } from '../motor/hoyNoCircula';
import { horaCorta, proximas } from '../motor/horarios';
import { cancelar, enFecha, permiso } from './avisos';
import type { Contingencia } from './contingencia';
import type { LugarGuardado } from './lugaresGuardados';

const K = 'mapcity:avisos-salida:v1';
const ANTES = 10 * 60000; // se avisa 10 min antes de la hora de salir
const MAX = 30; // iOS guarda hasta 64 notificaciones pendientes y hay otras (no circulas, rutinas...)

export interface Salida {
  lugar: LugarGuardado;
  dura: (llegada: Date) => number; // s de viaje para llegar a esa hora
  extra: number; // lo que se alarga hoy (lluvia, marchas, tianguis)
}

let fila: Promise<unknown> = Promise.resolve();
/** Programa los avisos. Devuelve false si faltó el permiso de notificaciones. */
export function programarSalidas(salidas: Salida[], auto: Auto, conting: Contingencia | null): Promise<boolean> {
  const p = fila.catch(() => undefined).then(() => reprogramar(salidas, auto, conting));
  fila = p;
  return p;
}

async function reprogramar(salidas: Salida[], auto: Auto, conting: Contingencia | null): Promise<boolean> {
  const ahora = new Date();
  const lista = salidas
    .flatMap(({ lugar, dura, extra }) =>
      lugar.horario ? proximas(lugar.horario, dura, extra, ahora).map((x) => ({ ...x, lugar })) : [],
    )
    .filter((x) => x.salida.getTime() - ANTES > ahora.getTime() + 30000)
    .sort((a, b) => a.salida.getTime() - b.salida.getTime())
    .slice(0, MAX);
  await cancelar(JSON.parse((await AsyncStorage.getItem(K)) ?? '[]') as string[]);
  await AsyncStorage.removeItem(K);
  if (!lista.length) return true;
  if (!(await permiso())) return false;
  const ids: string[] = [];
  for (const { lugar, salida, llegada } of lista) {
    const noCircula = motivoNoCircula(auto, llegada, conting) && llegada.getHours() >= 5 && salida.getHours() < 22;
    const { latitude, longitude, nombre } = lugar;
    ids.push(
      await enFecha(
        noCircula ? `Hoy no circulas: ¿cómo llegas a ${nombre}?` : `Sal a las ${horaCorta(salida)} para llegar a ${nombre}`,
        noCircula
          ? `Tienes que estar a las ${horaCorta(llegada)}. Busca otro transporte con tiempo.`
          : `Para estar a las ${horaCorta(llegada)}. Toca para ver la ruta de hoy.`,
        new Date(salida.getTime() - ANTES),
        noCircula ? undefined : { rutina: { latitude, longitude, nombre } },
      ),
    );
    await AsyncStorage.setItem(K, JSON.stringify(ids));
  }
  return true;
}
