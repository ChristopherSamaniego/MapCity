// Simulación de extremo a extremo: semáforo real conocido → coches con GPS ruidoso →
// Detector → Estimador → comparación contra la verdad.
// Ejecutar: npx tsx scripts/simular.ts

import { Detector, Muestra } from '../src/motor/detector';
import { estadoActual, estimarPlan } from '../src/motor/estimador';
import { descubrir } from '../src/motor/descubridor';
import { desplazar, distancia } from '../src/motor/geo';
import { Evento, ParadaLibre, Semaforo } from '../src/motor/tipos';
import { mod } from '../src/motor/tiempo';

// --- azar reproducible ---
let semilla = 12345;
const azar = () => {
  semilla |= 0;
  semilla = (semilla + 0x6d2b79f5) | 0;
  let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const normal = () => Math.sqrt(-2 * Math.log(azar() + 1e-12)) * Math.cos(2 * Math.PI * azar());

// --- semáforo real (lo que queremos adivinar) ---
const S: Semaforo = { id: 'prueba', latitude: 19.4295, longitude: -99.1627, tipo: 'vehicular' };
const SEÑUELO: Semaforo = { id: 'senuelo', latitude: 19.4295, longitude: -99.159, tipo: 'vehicular' }; // otro cruce al este
let CONOCIDOS: Semaforo[] = [S, SEÑUELO]; // lo que "está en OpenStreetMap"
let MODO_ALTO = false; // en vez de semáforo, un alto: todos paran 3–13 s y siguen
const PARADAS: ParadaLibre[] = [];
let REAL = { ciclo: 96, verde: 48, amarillo: 3, desfase: 17 };
let VEL_BASE = 11; // m/s (+0–4) // desfase: s desde medianoche

function luzReal(tMs: number) {
  const medianoche = new Date(tMs);
  medianoche.setHours(0, 0, 0, 0);
  const t = mod((tMs - medianoche.getTime()) / 1000 - REAL.desfase, REAL.ciclo);
  const fase = t < REAL.verde ? 'verde' : t < REAL.verde + REAL.amarillo ? 'amarillo' : 'rojo';
  return { fase, inicioVerde: tMs - t * 1000 };
}

let paradasReales = 0;
let atorados = 0;

// --- un coche que se acerca de sur a norte ---
function simularCoche(t0: number, detector: Detector): Evento[] {
  const eventos: Evento[] = [];
  const crucero = VEL_BASE + azar() * 4;
  const fila = MODO_ALTO ? azar() * 15 : azar() < 0.6 ? azar() * 50 : azar() * 8; // m detrás de la línea si le toca parar
  const alto = -2 - fila;
  let x = -1000; // empieza lejos: el detector ignora las paradas del primer minuto
  let v = crucero;
  let t = t0;
  let siguienteMuestra = t0;
  let esperaHasta: number | null = null;
  let tBloqueo = 0; // tiempo en que quedó detenido
  let contado = false;
  let decidio = false;
  let siguePorAmarillo = false;
  while (x < 300) {
    if (t - t0 > 15 * 60000) {
      atorados++;
      break; // coche atorado (no debería pasar)
    }
    const luz = luzReal(t);
    const antesDelAlto = x < alto;
    // En amarillo: si ya no alcanza a frenar cómodo (3 m/s²), se lo pasa
    if (luz.fase === 'amarillo' && !decidio) {
      decidio = true;
      siguePorAmarillo = alto - x < (v * v) / (2 * 3);
    }
    if (luz.fase === 'verde') decidio = siguePorAmarillo = false;
    const debeParar = MODO_ALTO || luz.fase === 'rojo' || (luz.fase === 'amarillo' && !siguePorAmarillo);
    if (antesDelAlto && debeParar) {
      v = Math.min(crucero, v + 2.5 * 0.2, Math.sqrt(Math.max(0, 2 * 2.5 * (alto - x))));
      if (v < 0.3 || alto - x < 1) {
        x = alto; // queda exactamente en su lugar de la fila
        v = 0;
        if (!tBloqueo) tBloqueo = t;
      }
    } else if (v === 0 && tBloqueo) {
      // en verde: arranca cuando le toca según su posición en la fila
      if (esperaHasta == null && (MODO_ALTO || luz.fase === 'verde'))
        esperaHasta = MODO_ALTO ? tBloqueo + (3 + azar() * 10) * 1000 : luz.inicioVerde + (2 + fila / 5) * 1000;
      if (esperaHasta != null && t >= esperaHasta) v = 0.5;
    } else {
      v = Math.min(crucero, v + 2.5 * 0.2);
    }
    if (v > 0 && tBloqueo && t < (esperaHasta ?? Infinity)) v = 0;
    if (tBloqueo && !contado) {
      contado = true;
      paradasReales++;
    }
    x += v * 0.2;
    t += 200;
    if (t >= siguienteMuestra) {
      siguienteMuestra += 1000;
      const p = desplazar(desplazar(S, 0, x + normal() * 3), 90, normal() * 3);
      const m: Muestra = {
        ...p,
        t,
        velocidad: Math.max(0, v + normal() * 0.3),
        rumbo: v > 0.5 ? mod(normal() * 5, 360) : null,
      };
      eventos.push(...detector.procesar(m));
    }
  }
  return eventos;
}

function generar(dias: string[], hInicio: number, hFin: number, cadaSeg: number): Evento[] {
  const eventos: Evento[] = [];
  for (const dia of dias) {
    let t = new Date(`${dia}T${String(hInicio).padStart(2, '0')}:00:00`).getTime();
    const fin = new Date(`${dia}T${String(hFin).padStart(2, '0')}:00:00`).getTime();
    while (t < fin) {
      const detector = new Detector(() => CONOCIDOS);
      eventos.push(...simularCoche(t, detector));
      PARADAS.push(...detector.tomarParadas());
      t += -Math.log(azar() + 1e-12) * cadaSeg * 1000; // llegadas aleatorias
    }
  }
  return eventos;
}

function evaluar(nombre: string, eventos: Evento[], ahora: number) {
  const arr = eventos.filter((e) => e.tipo === 'arranque').length;
  const pas = eventos.filter((e) => e.tipo === 'pase').length;
  const otros = eventos.filter((e) => e.semaforoId !== S.id).length;
  const plan = estimarPlan(eventos, ahora);
  console.log(`\n=== ${nombre} ===`);
  console.log(
    `eventos: ${arr} arranques (de ${paradasReales} paradas reales), ${pas} pases (${otros} asignados al semáforo equivocado)`,
  );
  if (atorados) console.log(`AVISO: ${atorados} coches atorados`);
  paradasReales = 0;
  atorados = 0;
  if (!plan) return console.log('Sin estimación (datos insuficientes)');
  console.log(
    `real:     ciclo ${REAL.ciclo}s, verde ${REAL.verde}s, amarillo ${REAL.amarillo}s, rojo ${REAL.ciclo - REAL.verde - REAL.amarillo}s`,
  );
  console.log(
    `estimado: ciclo ${plan.ciclo}s, verde ${plan.verde}s, amarillo ${plan.amarillo}s, rojo ${plan.rojo}s · ${plan.fuente} · confianza ${Math.round(plan.confianza * 100)}%`,
  );
  // Comparar el cambio a verde predicho vs real durante los siguientes 10 minutos
  let aciertos = 0;
  let total = 0;
  const errores: number[] = [];
  for (let t = ahora; t < ahora + 600000; t += 1000) {
    const e = estadoActual(plan, t);
    const r = luzReal(t);
    total++;
    if (e.fase === r.fase) aciertos++;
    if (r.fase === 'rojo' && e.fase === 'rojo') {
      const realRest = (r.inicioVerde + REAL.ciclo * 1000 - t) / 1000;
      errores.push(Math.abs(e.restante - realRest));
    }
  }
  const prom = errores.reduce((a, b) => a + b, 0) / Math.max(1, errores.length);
  console.log(`color correcto: ${Math.round((100 * aciertos) / total)}% del tiempo`);
  console.log(`error promedio de "cuánto falta para el verde": ${prom.toFixed(1)} s`);
}

const dias = ['2026-12-08', '2026-12-09', '2026-12-10'];

// A) Muchos usuarios (un coche con la app cada ~2 min)
let ev = generar(dias, 10, 16, 120);
evaluar('A) Muchos usuarios, en vivo', ev, new Date('2026-12-10T15:30:00').getTime());

// B) Pocos usuarios (uno cada ~12 min)
semilla = 999;
ev = generar(dias, 10, 16, 720);
evaluar('B) Pocos usuarios, en vivo', ev, new Date('2026-12-10T15:30:00').getTime());

// C) Sin datos de hoy: usa el histórico de los días anteriores
semilla = 4242;
ev = generar(dias, 10, 16, 300);
evaluar('C) Histórico (sin datos de hoy)', ev, new Date('2026-12-11T12:00:00').getTime());

// D) Vía rápida: 60–75 km/h, amarillo de 4 s, ciclo de 120 s
semilla = 777;
REAL = { ciclo: 120, verde: 70, amarillo: 4, desfase: 40 };
VEL_BASE = 17;
ev = generar(dias, 10, 16, 120);
evaluar('D) Vía rápida', ev, new Date('2026-12-10T15:30:00').getTime());

// E) Semáforo que NO está en OpenStreetMap: la app debe descubrirlo con las paradas
semilla = 2024;
REAL = { ciclo: 96, verde: 48, amarillo: 3, desfase: 17 };
VEL_BASE = 11;
CONOCIDOS = [SEÑUELO];
PARADAS.length = 0;
generar(dias, 10, 16, 300);
let d = descubrir(PARADAS, (p, r) => CONOCIDOS.filter((s) => distancia(p, s) <= r));
console.log(`
=== E) Semáforo que falta en el mapa ===`);
console.log(`${PARADAS.length} paradas sin semáforo conocido → ${d.semaforos.length} semáforo(s) descubierto(s) (esperado 1)`);
for (const s of d.semaforos) console.log(`  ${s.id} a ${distancia(s, S).toFixed(0)} m de la línea de alto real`);
evaluar('E) Tiempos del semáforo descubierto', d.eventos.map((e) => ({ ...e, semaforoId: S.id })), new Date('2026-12-10T15:30:00').getTime());

// F) Un ALTO (no semáforo): todos paran unos segundos al azar. No debe "descubrir" nada.
semilla = 31337;
MODO_ALTO = true;
PARADAS.length = 0;
generar(dias, 10, 16, 120);
d = descubrir(PARADAS, (p, r) => CONOCIDOS.filter((s) => distancia(p, s) <= r));
console.log(`
=== F) Esquina con alto (falso positivo) ===`);
console.log(`${PARADAS.length} paradas (de ${paradasReales} reales, ${atorados} coches atorados) → ${d.semaforos.length} semáforo(s) descubierto(s) (esperado 0)`);
