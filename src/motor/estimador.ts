// Estimador de planes semafóricos a partir de eventos pasivos.
//
// 1. Cada "arranque" permite estimar un inicio de verde: el coche arrancó
//    REACCION + distancia/VEL_ONDA segundos después del verde (la fila arranca de adelante hacia atrás).
// 2. La DURACIÓN DEL CICLO sale de las diferencias entre inicios de verde cercanos en el tiempo:
//    todas deben ser múltiplos del ciclo. Se busca el ciclo C que maximiza la coherencia
//    promedio cos(2π·Δ/C) (idea del "MCD aproximado" de la literatura con GPS de taxis).
// 3. La FASE (cuándo empieza el verde) se toma de los arranques recientes (en vivo) o,
//    si los controladores están sincronizados por reloj, del histórico de días anteriores.
// 4. La duración del VERDE sale de los "pases" (coches que cruzaron sin frenar) y de las
//    paradas de coches que quedaron primeros en la fila (cota superior).
// Todo se calcula por semáforo, por sentido y por franja horaria.

import { Estado, Evento, EventoArranque, EventoPase, Plan } from './tipos';
import { claveDia, claveFranja, inicioDelDia, mod } from './tiempo';

const REACCION = 2; // s que tarda el primer coche en arrancar
const VEL_ONDA = 5; // m/s a la que se propaga el arranque hacia atrás en la fila
const AMARILLO_DEFECTO = 3; // s, si aún no hay suficientes pases
const T_PERCEPCION = 1; // s (fórmula ITE para el amarillo)
const DESACELERACION = 3.05; // m/s² (fórmula ITE)

/**
 * Amarillo según la fórmula del ITE: y = t + v / (2a), con v = velocidad a la que
 * circula el 85% de los coches que cruzan sin frenar (así se diseñan los amarillos).
 * En calles de 50 km/h da ~3 s; en vías rápidas, 4–5 s.
 */
function estimarAmarillo(velocidadesPase: number[]): number {
  if (velocidadesPase.length < 5) return AMARILLO_DEFECTO;
  const v85 = percentil(velocidadesPase, 0.85);
  return clamp(Math.round(T_PERCEPCION + v85 / (2 * DESACELERACION)), 3, 5);
}
const C_MIN = 30;
const C_MAX = 200;
const VENTANA_PARES = 3600; // s: solo se comparan inicios de verde con menos de 1 h de diferencia
const VENTANA_VIVO = 20 * 60 * 1000;
const HISTORIA = 28 * 24 * 3600 * 1000;
const MIN_ARRANQUES = 4;

export function inicioVerdeDe(e: EventoArranque): number {
  return e.t - (REACCION + e.distancia / VEL_ONDA) * 1000;
}

/** Une estimaciones del mismo verde (varios coches en la misma fila). */
export function agruparVerdes(ts: number[]): number[] {
  const orden = [...ts].sort((a, b) => a - b);
  const res: number[] = [];
  let grupo: number[] = [];
  for (const t of orden) {
    if (grupo.length && t - grupo[0] > 10000) {
      res.push(grupo.reduce((a, b) => a + b, 0) / grupo.length);
      grupo = [];
    }
    grupo.push(t);
  }
  if (grupo.length) res.push(grupo.reduce((a, b) => a + b, 0) / grupo.length);
  return res;
}

function puntaje(deltas: number[], C: number): number {
  let s = 0;
  // Dos inicios de verde distintos nunca están más cerca que un ciclo: una diferencia mucho menor
  // que C contradice ese ciclo (si no, salidas al azar muy seguidas "encajan" con cualquier ciclo largo).
  for (const d of deltas) s += d < 0.75 * C ? -1 : Math.cos((2 * Math.PI * d) / C);
  return s / deltas.length;
}

// El ciclo solo cambia cuando llegan datos nuevos, pero los planes se recalculan cada 30 s: se guarda
// el resultado por conjunto de verdes (la búsqueda prueba 170 ciclos contra miles de pares).
type Ciclo = { ciclo: number; coherencia: number; pares: number } | null;
const cacheCiclos = new Map<string, Ciclo>();
const MAX_CACHE = 3000;

export function estimarCiclo(verdesMs: number[]): Ciclo {
  let suma = 0;
  for (const v of verdesMs) suma += v;
  const clave = `${verdesMs.length}|${Math.min(...verdesMs)}|${Math.max(...verdesMs)}|${suma}`;
  const guardado = cacheCiclos.get(clave);
  if (guardado !== undefined) return guardado;
  const r = calcularCiclo(verdesMs);
  if (cacheCiclos.size >= MAX_CACHE) cacheCiclos.delete(cacheCiclos.keys().next().value!);
  cacheCiclos.set(clave, r);
  return r;
}

function calcularCiclo(verdesMs: number[]): Ciclo {
  const ts = [...verdesMs].sort((a, b) => a - b).map((t) => t / 1000);
  let deltas: number[] = [];
  for (let i = 0; i < ts.length; i++)
    for (let j = i + 1; j < ts.length && ts[j] - ts[i] <= VENTANA_PARES; j++) deltas.push(ts[j] - ts[i]);
  if (deltas.length < 3) return null;
  if (deltas.length > 4000) deltas = deltas.slice(-4000);

  // Búsqueda gruesa (1 s). En empate gana el ciclo mayor: los submúltiplos del ciclo
  // real también "encajan", pero con ruido encajan peor.
  let mejor = { C: C_MIN, p: -Infinity };
  for (let C = C_MIN; C <= C_MAX; C++) {
    const p = puntaje(deltas, C);
    if (p >= mejor.p - 1e-9) mejor = { C, p };
  }
  // Refinamiento (0.1 s) y ajuste al segundo entero: los controladores usan ciclos enteros
  for (let C = mejor.C - 1; C <= mejor.C + 1; C += 0.1) {
    const p = puntaje(deltas, C);
    if (p > mejor.p) mejor = { C, p };
  }
  const entero = Math.round(mejor.C);
  const ciclo = Math.abs(mejor.C - entero) <= 0.15 ? entero : Math.round(mejor.C * 10) / 10;
  return { ciclo, coherencia: Math.max(0, puntaje(deltas, ciclo)), pares: deltas.length };
}

/** Promedio circular de instantes (s) módulo C. */
function faseCircular(ts: number[], C: number) {
  let c = 0;
  let s = 0;
  for (const t of ts) {
    c += Math.cos((2 * Math.PI * t) / C);
    s += Math.sin((2 * Math.PI * t) / C);
  }
  return {
    fase: mod((Math.atan2(s, c) / (2 * Math.PI)) * C, C),
    R: Math.hypot(c, s) / ts.length,
  };
}

function percentil(xs: number[], q: number): number {
  const o = [...xs].sort((a, b) => a - b);
  return o[Math.min(o.length - 1, Math.max(0, Math.round(q * (o.length - 1))))];
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Estima el plan de UN semáforo en UN sentido, para la franja horaria de `ahora`. */
export function estimarPlan(eventos: Evento[], ahora: number): Plan | null {
  const franja = claveFranja(ahora);
  const rel = eventos.filter((e) => e.t <= ahora && ahora - e.t < HISTORIA && claveFranja(e.t) === franja);
  const arranques = rel.filter((e): e is EventoArranque => e.tipo === 'arranque');
  if (arranques.length < MIN_ARRANQUES) return null;

  const verdes = agruparVerdes(arranques.map(inicioVerdeDe));
  const c = estimarCiclo(verdes);
  if (!c || c.coherencia < 0.5) return null;
  const C = c.ciclo;

  // Fase de cada día (segundos desde medianoche, módulo C)
  const porDia = new Map<string, number[]>();
  for (const v of verdes) {
    const k = claveDia(v);
    if (!porDia.has(k)) porDia.set(k, []);
    porDia.get(k)!.push((v - inicioDelDia(v)) / 1000);
  }
  const fasesDia = new Map<string, number>();
  for (const [k, ts] of porDia) fasesDia.set(k, faseCircular(ts, C).fase);

  // Fase actual: en vivo si hay arranques recientes; si no, histórico
  let fase: number;
  let confFase: number;
  let fuente: Plan['fuente'];
  let validoHasta: number;
  const recientes = verdes.filter((v) => ahora - v <= VENTANA_VIVO);
  if (recientes.length) {
    const f = faseCircular(recientes.map((v) => (v - inicioDelDia(ahora)) / 1000), C);
    const ultimo = Math.max(...recientes);
    fase = f.fase;
    confFase = (recientes.length === 1 ? 0.7 : f.R) * (1 - (0.5 * (ahora - ultimo)) / VENTANA_VIVO);
    fuente = 'en_vivo';
    validoHasta = ultimo + VENTANA_VIVO;
  } else {
    // Solo sirve si el semáforo repite la misma fase todos los días (reloj sincronizado)
    if (fasesDia.size < 2) return null;
    const f = faseCircular([...fasesDia.values()], C);
    if (f.R < 0.8) return null;
    fase = f.fase;
    confFase = f.R * 0.75;
    fuente = 'historico';
    validoHasta = ahora + 15 * 60 * 1000;
  }

  // Duración del verde
  const pases: number[] = [];
  const topes: number[] = [];
  for (const e of rel) {
    const fd = fasesDia.get(claveDia(e.t));
    if (fd == null) continue;
    const relativo = (x: number) => mod((x - inicioDelDia(e.t)) / 1000 - fd, C);
    if (e.tipo === 'pase') {
      const r = relativo(e.t);
      pases.push(r > C - 8 ? r - C : r); // un poco antes del verde estimado = ruido
    } else if (e.distancia < 12 && e.espera >= 3 && e.espera < C - 5) {
      // Quedó primero en la fila: al detenerse ya estaba en amarillo o rojo
      topes.push(relativo(e.t - e.espera * 1000));
    }
  }
  const amarillo = estimarAmarillo(
    rel.filter((e): e is EventoPase => e.tipo === 'pase').map((e) => e.velocidad),
  );
  let verde: number;
  let confDur = 1;
  const tope = topes.length ? percentil(topes, 0.1) : null;
  if (pases.length >= 3) {
    // Los pases más tardíos marcan el fin del verde (algunos cruzan en amarillo: se resta 1 s)
    verde = percentil(pases, 0.97) - 1;
    if (tope != null) verde = Math.min(verde, tope);
  } else if (tope != null) {
    verde = tope - 2;
    confDur = 0.8;
  } else {
    verde = (C - amarillo) / 2;
    confDur = 0.6;
  }
  verde = Math.round(clamp(verde, 5, C - amarillo - 5));

  return {
    ciclo: C,
    verde,
    amarillo,
    rojo: Math.round((C - verde - amarillo) * 10) / 10,
    inicioVerde: inicioDelDia(ahora) + fase * 1000,
    confianza: clamp(c.coherencia * Math.min(1, c.pares / 10) * confFase * confDur, 0, 1),
    muestras: arranques.length,
    fuente,
    validoHasta,
  };
}

export const claveSentido = (semaforoId: string, sector: string) => `${semaforoId}:${sector}`;

/** Agrupa todos los eventos por semáforo+sentido y estima cada plan. */
export function estimarTodos(eventos: Evento[], ahora: number): Map<string, Plan> {
  const grupos = new Map<string, Evento[]>();
  for (const e of eventos) {
    const k = claveSentido(e.semaforoId, e.sector);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k)!.push(e);
  }
  const planes = new Map<string, Plan>();
  for (const [k, evs] of grupos) {
    const p = estimarPlan(evs, ahora);
    if (p) planes.set(k, p);
  }
  return planes;
}

export function estadoActual(p: Plan, ahora = Date.now()): Estado {
  const t = mod((ahora - p.inicioVerde) / 1000, p.ciclo);
  if (t < p.verde) return { fase: 'verde', restante: Math.ceil(p.verde - t) };
  if (t < p.verde + p.amarillo) return { fase: 'amarillo', restante: Math.ceil(p.verde + p.amarillo - t) };
  return { fase: 'rojo', restante: Math.ceil(p.ciclo - t) };
}
