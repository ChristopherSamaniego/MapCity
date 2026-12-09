// Avisos locales (notificaciones programadas en el teléfono; funcionan en Expo Go):
// - Parquímetro: 10 min antes de que se venza el tiempo que pagaste, y al vencerse.
// - No circulas: la noche anterior y esa mañana (Hoy No Circula normal o por contingencia), y en cuanto
//   cambia la contingencia.
// - Verificación: al empezar tu periodo y a media del último mes.
// Nada de esto sale del teléfono.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Auto, motivoNoCircula, novedadCircula, Vista } from '../motor/hoyNoCircula';
import { ENGOMADO, periodosVerificacion } from '../motor/tramites';
import { Contingencia, fechaClave } from './contingencia';

const CANAL = 'avisos';
const K_PARQ = 'mapcity:parquimetro:v1';
const K_HNC = 'mapcity:avisos-hnc:v1';
const K_YA = 'mapcity:avisos-dados:v1'; // avisos inmediatos ya dados (para no repetirlos)
const HORA_NOCHE = 20; // 20:30 la noche anterior (después del boletín de contingencia de las 20:00)
const MIN_NOCHE = 30;
const K_VISTA = 'mapcity:contingencia-vista:v1'; // la contingencia como estaba la última vez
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
export async function permiso(): Promise<boolean> {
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

export const cancelar = async (ids: string[]) => {
  for (const id of ids) await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
};

export const enFecha = (titulo: string, cuerpo: string, fecha: Date, data?: Record<string, unknown>) =>
  Notifications.scheduleNotificationAsync({
    content: { title: titulo, body: cuerpo, ...(data ? { data } : {}) },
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

const textoDia = (motivo: 'normal' | 'contingencia') => ({
  titulo: motivo === 'contingencia' ? 'Hoy no circulas: contingencia ambiental' : 'Hoy no circulas',
  cuerpo: 'Tu auto no circula hoy de 5:00 a 22:00.',
});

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

/** Avisa en este momento si la contingencia cambió y te afecta (una sola vez por cambio). */
async function avisarNovedad(auto: Auto, conting: Contingencia): Promise<void> {
  const ahora = new Date();
  const previa = await leer<Vista | null>(K_VISTA, null);
  const n = novedadCircula(auto, previa, conting, ahora);
  const dados = await leer<string[]>(K_YA, []);
  if (n && !dados.includes(n.clave)) {
    if (!(await permiso())) return;
    await enFecha(n.titulo, n.cuerpo, new Date(Date.now() + 2000));
    await AsyncStorage.setItem(K_YA, JSON.stringify([...dados, n.clave].slice(-20)));
  }
  const vista: Vista = { activa: conting.activa, numero: conting.boletin?.numero ?? null, t: ahora.getTime() };
  await AsyncStorage.setItem(K_VISTA, JSON.stringify(vista));
}

/**
 * Reprograma los avisos de la noche anterior y de la mañana (próximos 7 días) y de verificación. Se llama al abrir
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

  if (conting) await avisarNovedad(auto, conting);
  const ahora = new Date();
  const ids: string[] = [];
  const dados = new Set(await leer<string[]>(K_YA, []));
  for (let i = 0; i <= 7; i++) {
    const d = dia(ahora, i);
    const motivo = motivoNoCircula(auto, d, conting);
    if (!motivo) continue;
    const { titulo, cuerpo } = textoNoche(motivo, d);
    const cuando = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, HORA_NOCHE, MIN_NOCHE);
    // Si ya se avisó esta misma tarde (al salir el boletín), no se repite a las 20:30
    const yaDicho = ahora.getHours() >= 18 && dados.has(`${fechaClave(d)}:contingencia`);
    if (cuando > ahora && !yaDicho) ids.push(await enFecha(titulo, cuerpo, cuando));
    const temprano = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 6, 30);
    const hoy = textoDia(motivo);
    if (temprano > ahora) ids.push(await enFecha(hoy.titulo, hoy.cuerpo, temprano));
  }
  // Con la app cerrada no se sabe qué dirá el boletín de las 20:00: al menos un recordatorio
  const reciente = conting?.boletin?.fecha && conting.boletin.fecha >= fechaClave(dia(ahora, -1));
  const recordatorio = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), HORA_NOCHE, 20);
  if (conting?.activa && reciente && auto.holograma !== 'exento' && recordatorio > ahora)
    if (!conting.restricciones[fechaClave(dia(ahora, 1))])
      ids.push(
        await enFecha('¿Mañana circulas?', 'Sigue la contingencia. Abre MapCity para ver la lista nueva.', recordatorio),
      );
  for (const v of avisosVerificacion(auto, ahora)) ids.push(await enFecha(v.titulo, v.cuerpo, v.fecha));
  await AsyncStorage.setItem(K_HNC, JSON.stringify(ids));
}
