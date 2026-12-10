// ¿Conviene salir ahora o un poco después? Simula el recorrido saliendo a distintas horas y suma
// la espera en cada semáforo de la ruta con el plan de ESA hora (cada franja horaria tiene el suyo).
// Si el plan es confiable se usa la fase exacta a la que llegarías; si no, la espera promedio.
// OJO: OSRM no conoce el tráfico; aquí solo cambia el tiempo en semáforos.

import { claveSentido, cruceDe, estadoActual, estimarTodos } from '../motor/estimador';
import { Evento, Plan } from '../motor/tipos';
import { Ruta } from './servicios';
import { esperaPromedio, SemaforoEnRuta } from './semaforosEnRuta';

const DESFASES = [0, 10, 20, 30, 45, 60]; // minutos
const CONF_FASE = 0.5;
const AHORRO_MIN = 60; // s: menos que esto no vale la pena sugerirlo

function esperaEn(plan: Plan | undefined, llegada: number): number {
  if (!plan || plan.confianza < CONF_FASE || llegada > plan.validoHasta + 3 * 3600e3) return esperaPromedio(plan);
  const e = estadoActual(plan, llegada);
  if (e.fase === 'verde') return 0;
  if (e.fase === 'amarillo') return e.restante + plan.rojo;
  return e.restante;
}

/** Segundos de espera en semáforos saliendo a la hora `salida`. */
export function esperaSaliendo(ruta: Ruta, sems: SemaforoEnRuta[], planes: Map<string, Plan>, salida: number): number {
  const v = ruta.distancia / Math.max(1, ruta.duracion); // m/s promedio de OSRM
  let t = salida;
  let ultimoA = 0;
  let total = 0;
  for (const s of sems) {
    t += ((s.a - ultimoA) / v) * 1000;
    ultimoA = s.a;
    const w = esperaEn(planes.get(claveSentido(s.semaforo.id, s.sector)), t);
    total += w;
    t += w * 1000;
  }
  return total;
}

export interface Sugerencia {
  minutos: number; // en cuántos minutos conviene salir (0 = ahora)
  ahorro: number; // s menos de espera que saliendo ahora
  esperaAhora: number;
}

/** Hora de salida (próxima hora) con menos tiempo en semáforos, o null si no hay datos suficientes. */
export function mejorSalida(ruta: Ruta, sems: SemaforoEnRuta[], eventos: Evento[], ahora = Date.now()): Sugerencia | null {
  const ids = new Set(sems.map((s) => cruceDe(s.semaforo.id)));
  const propios = eventos.filter((e) => ids.has(cruceDe(e.semaforoId)));
  if (propios.length < 10) return null;
  const opciones = DESFASES.map((m) => {
    const salida = ahora + m * 60e3;
    // Plan de cada semáforo para la franja de esa hora de salida
    const planes = estimarTodos(propios, salida);
    const conDatos = sems.filter((s) => planes.has(claveSentido(s.semaforo.id, s.sector))).length;
    return { m, espera: esperaSaliendo(ruta, sems, planes, salida), conDatos };
  });
  // Con pocos semáforos medidos la comparación no dice nada
  if (opciones[0].conDatos < Math.max(2, sems.length * 0.3)) return null;
  const ahoraOp = opciones[0];
  const masCorta = opciones.reduce((x, y) => (y.espera < x.espera ? y : x), ahoraOp);
  if (ahoraOp.espera - masCorta.espera < AHORRO_MIN) return { minutos: 0, ahorro: 0, esperaAhora: ahoraOp.espera };
  return { minutos: masCorta.m, ahorro: ahoraOp.espera - masCorta.espera, esperaAhora: ahoraOp.espera };
}
