// "¿Circulo hoy?" al momento: guarda la última revisión de la contingencia en el teléfono (para mostrarla
// al instante) y la vuelve a consultar. También avisa desde segundo plano (al manejar y, en la
// compilación propia, de vez en cuando con la app cerrada). Igual en Android y iPhone.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { cargarAjustes } from './almacen';
import { programarAvisosAuto } from './avisos';
import { type Contingencia, consultarContingencia, fechaClave } from './contingencia';

const K = 'mapcity:contingencia:v1';
/** Después de este tiempo sin revisar, ya no se da por seguro. */
export const VIGENCIA = 30 * 60000;

export interface Revisada {
  datos: Contingencia;
  t: number; // cuándo se revisó (ms)
}

let ultima: Revisada | null = null;
let cargada: Promise<Revisada | null> | null = null;
let enCurso: Promise<Revisada | null> | null = null;

/** Lo último que se supo, guardado en el teléfono. */
export const cargarRevisada = () =>
  (cargada ??= AsyncStorage.getItem(K)
    .then((x) => (ultima ??= x ? (JSON.parse(x) as Revisada) : null))
    .catch(() => null));

async function revisar(): Promise<Revisada | null> {
  const previa = await cargarRevisada();
  const c = await consultarContingencia();
  if (!c) return null;
  let { datos } = c;
  // La portada no trae la lista de placas: se conserva la que ya se tenía
  if (!c.completa && datos.activa && previa?.datos.activa) {
    const hoy = fechaClave(new Date());
    const restricciones = Object.fromEntries(Object.entries(previa.datos.restricciones).filter(([f]) => f >= hoy));
    datos = previa.datos.boletin?.numero === datos.boletin?.numero ? { ...previa.datos, restricciones } : { ...datos, restricciones };
  }
  ultima = { datos, t: c.t };
  AsyncStorage.setItem(K, JSON.stringify(ultima)).catch(() => undefined);
  return ultima;
}

/** Consulta de nuevo. null si no se pudo. Dos llamadas a la vez comparten la misma consulta. */
export const revisarContingencia = () =>
  (enCurso ??= revisar().finally(() => {
    enCurso = null;
  }));

let ultimoFondo = 0;
/** Revisa y, si algo cambió, manda la notificación. Para llamarla desde segundo plano. */
export async function avisarCircula(cada = 10 * 60000): Promise<void> {
  if (Date.now() - ultimoFondo < cada) return;
  ultimoFondo = Date.now();
  const r = await revisarContingencia();
  if (!r) return;
  const a = await cargarAjustes();
  await programarAvisosAuto({ digito: a.placa, holograma: a.holograma }, r.datos, a.avisoNoche);
}
