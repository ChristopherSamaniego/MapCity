// Avisos locales (notificaciones programadas en el teléfono; funcionan en Expo Go):
// - Parquímetro: 10 min antes de que se venza el tiempo que pagaste, y al vencerse.
// - La noche anterior: "mañana no circulas" (Hoy No Circula normal o por contingencia).
// - Verificación: al empezar tu periodo y a media del último mes.
// Nada de esto sale del teléfono.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Auto, motivoNoCircula } from '../motor/hoyNoCircula';
import { ENGOMADO, periodosVerificacion } from '../motor/tramites';
import { Contingencia, fechaClave } from './contingencia';

const CANAL = 'avisos';
const K_PARQ = 'mapcity:parquimetro:v1';
const K_HNC = 'mapcity:avisos-hnc:v1';
const K_YA = 'mapcity:avisos-dados:v1'; // avisos inmediatos ya dados (para no repetirlos)
const HORA_NOCHE = 20; // 20:30 la noche anterior (después del boletín de contingencia de las 20:00)
const MIN_NOCHE = 30;
const DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

async function leer<T>(k: string, porOmision: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : porOmision;
  } catch {
    return porOmision;
  }
}

/** Pide permiso de notificaciones (solo cuando hace falta) y prepara el canal de Android. */
async function permiso(): Promise<boolean> {
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync(CANAL, {
      name: 'Avisos',
      // eslint-disable-next-line import/namespace -- se re-exporta con export *, el plugin de lint no lo sigue
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  let p = await Notifications.getPermissionsAsync();
  if (!p.granted && p.canAskAgain) p = await Notifications.requestPermissionsAsync();
  return p.granted;
}

const cancelar = async (ids: string[]) => {
  for (const id of ids) await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
};

const enFecha = (titulo: string, cuerpo: string, fecha: Date) =>
  Notifications.scheduleNotificationAsync({
    content: { title: titulo, body: cuerpo },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: fecha, channelId: CANAL },
  });

// ---------- Parquímetro ----------

export interface Parquimetro {
  vence: number; // ms epoch
  ids: string[];
}

export const cargarParquimetro = async (): Promise<Parquimetro | null> => {
  const p = await leer<Parquimetro | null>(K_PARQ, null);
  return p && p.vence > Date.now() ? p : null;
};

/** Programa el aviso del parquímetro. Devuelve la hora de vencimiento, o null sin permiso. */
export async function programarParquimetro(minutos: number): Promise<number | null> {
  await cancelarParquimetro();
  if (!(await permiso())) return null;
  const vence = Date.now() + minutos * 60000;
  const hora = new Date(vence).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
  const ids: string[] = [];
  if (minutos > 12)
    ids.push(
      await enFecha(
        'Tu parquímetro vence en 10 min',
        `Vence a las ${hora}. Paga más tiempo en la app o el parquímetro para evitar la multa o la inmovilización.`,
        new Date(vence - 10 * 60000),
      ),
    );
  ids.push(await enFecha('Se venció tu parquímetro', `Tu tiempo terminó a las ${hora}.`, new Date(vence)));
  await AsyncStorage.setItem(K_PARQ, JSON.stringify({ vence, ids } satisfies Parquimetro));
  return vence;
}

export async function cancelarParquimetro(): Promise<void> {
  const p = await leer<Parquimetro | null>(K_PARQ, null);
  if (p) await cancelar(p.ids);
  await AsyncStorage.removeItem(K_PARQ);
}

// ---------- Hoy No Circula y verificación ----------

const dia = (base: Date, mas: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + mas);

function textoNoche(motivo: 'normal' | 'contingencia', fecha: Date) {
  return motivo === 'contingencia'
    ? {
        titulo: 'Mañana no circulas: contingencia ambiental',
        cuerpo: `Por la contingencia, tu auto no circula el ${DIA[fecha.getDay()]} de 5:00 a 22:00. Planea otro transporte.`,
      }
    : {
        titulo: 'Mañana no circulas',
        cuerpo: `Hoy No Circula: tu auto no circula el ${DIA[fecha.getDay()]} de 5:00 a 22:00.`,
      };
}

/** Fechas de aviso de verificación del próximo año: inicio del periodo y día 15 del último mes. */
function avisosVerificacion(auto: Auto, hoy: Date): { fecha: Date; titulo: string; cuerpo: string }[] {
  if (auto.digito == null || auto.holograma === 'exento' || auto.holograma === '00') return [];
  const out: { fecha: Date; titulo: string; cuerpo: string }[] = [];
  const engomado = ENGOMADO[auto.digito];
  for (const anio of [hoy.getFullYear(), hoy.getFullYear() + 1])
    for (const [ini, fin] of periodosVerificacion(auto.digito)) {
      const a1 = anio + Math.floor(ini / 12);
      const a2 = anio + Math.floor(fin / 12);
      out.push({
        fecha: new Date(a1, ini % 12, 1, 10, 0),
        titulo: 'Empieza tu periodo de verificación',
        cuerpo: `Engomado ${engomado}: verificas en ${MESES[ini % 12]} y ${MESES[fin % 12]}. Saca tu cita con tiempo.`,
      });
      out.push({
        fecha: new Date(a2, fin % 12, 15, 10, 0),
        titulo: 'Se acaba tu periodo de verificación',
        cuerpo: `Tienes hasta el fin de ${MESES[fin % 12]} para verificar sin multa (engomado ${engomado}).`,
      });
    }
  return out
    .filter((x) => x.fecha.getTime() > hoy.getTime())
    .sort((a, b) => a.fecha.getTime() - b.fecha.getTime())
    .slice(0, 2);
}

/**
 * Reprograma los avisos de la noche anterior (próximos 7 días) y de verificación. Se llama al abrir
 * la app, al cambiar la placa/holograma y cuando llega un boletín de contingencia.
 * Va en fila: dos llamadas a la vez (al abrir, y al llegar el boletín) programarían todo doble.
 */
let fila: Promise<void> = Promise.resolve();
export function programarAvisosAuto(auto: Auto, conting: Contingencia | null, activo: boolean): Promise<void> {
  fila = fila.catch(() => undefined).then(() => reprogramar(auto, conting, activo));
  return fila;
}

async function reprogramar(auto: Auto, conting: Contingencia | null, activo: boolean): Promise<void> {
  const previos = await leer<string[]>(K_HNC, []);
  await cancelar(previos);
  await AsyncStorage.setItem(K_HNC, '[]');
  if (!activo || auto.digito == null || !auto.holograma) return;
  if (!(await permiso())) return;

  const ahora = new Date();
  const ids: string[] = [];
  const dados = new Set(await leer<string[]>(K_YA, []));
  for (let i = 0; i <= 7; i++) {
    const d = dia(ahora, i);
    const motivo = motivoNoCircula(auto, d, conting);
    if (!motivo) continue;
    const { titulo, cuerpo } = textoNoche(motivo, d);
    const cuando = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, HORA_NOCHE, MIN_NOCHE);
    if (cuando > ahora) ids.push(await enFecha(titulo, cuerpo, cuando));
    else if (motivo === 'contingencia' && i === 1) {
      // El boletín llegó después de las 20:30: se avisa ya (una sola vez por día)
      const clave = `${fechaClave(d)}:contingencia`;
      if (!dados.has(clave)) {
        dados.add(clave);
        // No va en `ids`: si se reprograma antes de 5 s no debe cancelarse
        await enFecha(titulo, cuerpo, new Date(Date.now() + 5000));
      }
    }
  }
  for (const v of avisosVerificacion(auto, ahora)) ids.push(await enFecha(v.titulo, v.cuerpo, v.fecha));
  await AsyncStorage.setItem(K_HNC, JSON.stringify(ids));
  await AsyncStorage.setItem(K_YA, JSON.stringify([...dados].slice(-20)));
}
