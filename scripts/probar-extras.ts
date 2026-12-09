// Pruebas de la lógica sin red: detector de baches, recordatorios del auto, Hoy No Circula en el viaje,
// casetas, costo de gasolina, posible choque y viajes de siempre. Uso: npx tsx scripts/probar-extras.ts

import { DetectorBaches } from '../src/motor/baches';
import { recordatorios, textoPeriodos } from '../src/motor/tramites';
import { hncEnViaje, motivoNoCircula } from '../src/motor/hoyNoCircula';
import { resumenSemana, textoSemana, ViajeMedido } from '../src/datos/estadisticas';
import { conReciente } from '../src/datos/lugaresGuardados';
import { gasolinerasSobreRuta, GASOLINERAS } from '../src/datos/servicios';
import { crearLinea } from '../src/nav/geometria';
import type { Contingencia } from '../src/datos/contingencia';
import { esCuota, PasoOsrm } from '../src/nav/servicios';
import { costoGasolina } from '../src/datos/servicios';
import { DetectorChoque } from '../src/motor/choque';
import { compararHoy, rutinaAhora, rutinas, textoHoy, ViajeHecho } from '../src/motor/rutinas';
import { LIMITES_CAPA, LIMITES_VISTAS, marcadores } from '../src/ui/marcadores';
import { descubrir } from '../src/motor/descubridor';
import { horarioEscolar, sinClases } from '../src/datos/camino';
import { ParadaLibre } from '../src/motor/tipos';

let fallas = 0;
function revisar(nombre: string, ok: boolean, detalle?: unknown) {
  if (!ok) fallas++;
  console.log(`${ok ? '✓' : '✗'} ${nombre}${ok || detalle === undefined ? '' : ` → ${JSON.stringify(detalle)}`}`);
}

// ---------- Baches ----------
/** Simula `ms` de lecturas cada 50 ms; `z(t)` da la aceleración vertical en g. */
function simular(ms: number, z: (t: number) => number) {
  const d = new DetectorBaches();
  const golpes: number[] = [];
  for (let t = 0; t <= ms; t += 50) {
    const g = d.medir(t, 0.02, 0.01, z(t));
    if (g != null) golpes.push(g);
  }
  return golpes;
}
const ruido = (t: number) => 1 + 0.05 * Math.sin(t / 37);
revisar('camino liso: sin golpes', simular(5000, ruido).length === 0);
const unBache = simular(3000, (t) => (t === 1000 ? 1.9 : t === 1050 ? 0.3 : ruido(t)));
revisar('un bache: un golpe', unBache.length === 1 && unBache[0] > 0.8, unBache);
const rebote = simular(3000, (t) => (t === 1000 ? 1.9 : t === 1400 ? 1.7 : ruido(t)));
revisar('el rebote de la suspensión no cuenta doble', rebote.length === 1, rebote);
const dos = simular(5000, (t) => (t === 1000 || t === 3500 ? 1.9 : ruido(t)));
revisar('dos baches separados: dos golpes', dos.length === 2, dos);
const agitado = simular(4000, (t) => (t >= 1000 && t <= 2500 ? 1 + 0.9 * Math.sin(t / 40) : ruido(t)));
revisar('teléfono en la mano (agitado): no cuenta', agitado.length === 0, agitado);

// ---------- Verificación y tenencia ----------
const dic = new Date(2026, 11, 8);
const r9 = recordatorios({ digito: 9, holograma: '1' }, dic);
revisar('placa 9 en diciembre: último mes para verificar', r9[0]?.urgente && r9[0].texto.includes('31 de diciembre'), r9);
const r5 = recordatorios({ digito: 5, holograma: '1' }, dic);
revisar('placa 5 en diciembre: verifica en enero y febrero', r5[0]?.texto.includes('enero y febrero'), r5);
revisar('exento: no verifica', recordatorios({ digito: 9, holograma: 'exento' }, dic).length === 0);
const ene = recordatorios({ digito: 1, holograma: '2' }, new Date(2027, 0, 10));
revisar('enero: tenencia sin urgencia', ene.some((x) => x.texto.includes('tenencia') && !x.urgente), ene);
const mar = recordatorios({ digito: 1, holograma: '2' }, new Date(2027, 2, 10));
revisar('marzo: verificación en abril y tenencia urgente', mar.length === 2 && mar[1].urgente, mar);
revisar('periodos de la placa 3', textoPeriodos(3) === 'mar–abr y sep–oct', textoPeriodos(3));

// ---------- Hoy No Circula durante el viaje ----------
const auto = { digito: 5, holograma: '1' as const }; // no circula los lunes
const lunes = (h: number, m = 0) => new Date(2026, 11, 7, h, m);
revisar('sale 4:40 y llega 5:20 el lunes', !!hncEnViaje(auto, lunes(4, 40), lunes(5, 20))?.includes('5:20'));
revisar('sale el lunes a las 10:00', !!hncEnViaje(auto, lunes(10), lunes(10, 30))?.includes('Hoy no circulas'));
revisar('sale 21:30: aún dentro del horario', hncEnViaje(auto, lunes(21, 30), lunes(22, 10)) != null);
revisar('martes sin problema', hncEnViaje(auto, new Date(2026, 11, 8, 10), new Date(2026, 11, 8, 11)) === null);
revisar('sin placa: nada', hncEnViaje({ digito: null, holograma: null }, lunes(10), lunes(11)) === null);

// ---------- Casetas ----------
const paso = (name: string, ref?: string, distance = 5000): PasoOsrm => ({
  name,
  ref,
  distance,
  maneuver: { type: 'continue', location: [0, 0] },
});
revisar('MEX 95D es de cuota', esCuota(paso('', 'MEX 95D')));
revisar('MEX 95 libre no', !esCuota(paso('Carretera Federal', 'MEX 95')));
revisar('Supervía Poniente', esCuota(paso('Supervía Poniente')));
revisar('Autopista Urbana Sur', esCuota(paso('Autopista Urbana Sur')));
revisar('Periférico no', !esCuota(paso('Anillo Periférico', 'Periférico')));
revisar('tramo corto no cuenta', !esCuota(paso('Autopista Urbana Sur', undefined, 100)));

// ---------- Costo ----------
const c = costoGasolina(24000, 12, 24);
revisar('24 km a 12 km/L con litro a $24 = $48', Math.round(c.pesos) === 48 && Math.round(c.litros) === 2, c);

// ---------- Posible choque ----------
function choque(golpeG: number, vAntes: number, vDespues: number[]) {
  const d = new DetectorChoque();
  d.medir(1000, 0, 0, golpeG, vAntes);
  return vDespues.some((v, i) => d.revisar(1000 + (i + 1) * 1000, v) != null);
}
revisar('golpe fuerte a 40 km/h y se detiene: posible choque', choque(5, 11, [6, 1, 0, 0]));
revisar('golpe fuerte pero sigue manejando: no', !choque(5, 11, [11, 11, 10, 11, 11, 11, 11, 11, 11, 0]));
revisar('golpe fuerte a vuelta de rueda: no', !choque(5, 2, [0, 0, 0]));
revisar('frenazo normal (1.2 g): no', !choque(1.2, 14, [5, 0, 0]));

// ---------- Viajes de siempre ----------
const casa = { latitude: 19.3600, longitude: -99.1600 };
const oficina = { latitude: 19.4270, longitude: -99.1677 };
const lunes8 = new Date(2026, 11, 7, 8, 0).getTime();
const viajes: ViajeHecho[] = [0, 1, 2, 3].map((d) => ({
  latitude: oficina.latitude + d * 0.0002,
  longitude: oficina.longitude,
  nombre: 'Oficina',
  dia: (1 + d) % 7,
  min: 8 * 60 + d * 10,
  t: lunes8 + d * 86400000,
}));
viajes.push({ ...casa, nombre: null, dia: 3, min: 19 * 60, t: lunes8 });
const rs = rutinas(viajes, lunes8 + 5 * 86400000);
revisar('aprende la rutina a la oficina', rs.length === 1 && rs[0].nombre === 'Oficina' && rs[0].veces === 4, rs);
const martes755 = new Date(2026, 11, 8, 7, 55);
revisar('martes 7:55 en casa: sugiere ir a la oficina', rutinaAhora(rs, martes755, casa)?.nombre === 'Oficina');
revisar('ya estás en la oficina: no sugiere', rutinaAhora(rs, martes755, oficina) === null);
revisar('domingo: no sugiere', rutinaAhora(rs, new Date(2026, 11, 13, 8, 0), casa) === null);
revisar('a las 11: no sugiere', rutinaAhora(rs, new Date(2026, 11, 8, 11, 0), casa) === null);
revisar('dos viajes no son rutina', rutinas(viajes.slice(0, 2), lunes8 + 86400000).length === 0);

// Hoy comparado con lo normal
const sinEstorbos = { marchas: 0, tianguis: 0, lluvia: null };
const t1 = textoHoy(compararHoy(rs[0], 1200, sinEstorbos));
revisar('sin historial ni estorbos: hoy normal, sal a la hora de siempre', t1 === 'Hoy normal · sal 8:20', t1);
const t2 = textoHoy(compararHoy(rs[0], 1200, { ...sinEstorbos, lluvia: 'lloviendo' }));
revisar('con lluvia: 4 min más y sal antes', t2 === 'Hoy 4 min más de lo normal (lluvia) · sal 8:16', t2);
const medidos: ViajeHecho[] = viajes.map((v) => (v.nombre ? { ...v, dur: 1500, est: 1200 } : v));
const rm = rutinas(medidos, lunes8 + 5 * 86400000)[0];
revisar('aprende cuánto tardas de verdad', rm.duracion === 1500 && Math.abs((rm.factor ?? 0) - 1.25) < 1e-9, rm);
const t3 = textoHoy(compararHoy(rm, 1200, sinEstorbos));
revisar('con historial y sin estorbos: normal', t3 === 'Hoy normal · sal 8:20', t3);
const t4 = textoHoy(compararHoy(rm, 1200, { ...sinEstorbos, marchas: 1 }));
revisar('una marcha: 6 min más', t4 === 'Hoy 6 min más de lo normal (marcha en el camino) · sal 8:14', t4);
const t5 = textoHoy(compararHoy(rm, 900, sinEstorbos));
revisar('ruta más corta hoy: menos de lo normal', t5.startsWith('Hoy 6 min menos de lo normal'), t5);

// Semáforos en el mapa: en Expo Go se agrupan antes (cada punto es una vista nativa)
const muchos = Array.from({ length: 400 }, (_, i) => ({
  id: `s${i}`,
  latitude: 19.43 + (i % 20) * 0.0005,
  longitude: -99.13 + Math.floor(i / 20) * 0.0005,
  tipo: 'vehicular',
})) as unknown as Parameters<typeof marcadores>[0];
const vistaCerca = { latitude: 19.435, longitude: -99.125, latitudeDelta: 0.015, longitudeDelta: 0.015 };
const enCapa = marcadores(muchos, vistaCerca, () => false, LIMITES_CAPA);
const enVistas = marcadores(muchos, vistaCerca, () => false, LIMITES_VISTAS);
revisar('mapa propio: cada semáforo', enCapa.length === 400 && enCapa.every((m) => m.tipo === 'uno'));
revisar('Expo Go: agrupa si son demasiados', enVistas.length <= 160 && enVistas.some((m) => m.tipo === 'grupo'), enVistas.length);

// Descubridor: un ALTO o un embotellamiento (salidas al azar, una tras otra) no es un semáforo
let semilla = 7;
const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
let falsos = 0;
for (let prueba = 0; prueba < 50; prueba++) {
  const ps: ParadaLibre[] = [];
  let t = Date.UTC(2026, 11, 8, 15, 0);
  for (let i = 0; i < 12; i++) {
    t += (azar() < 0.3 ? 60 + azar() * 600 : 3 + azar() * 5) * 1000;
    ps.push({ latitude: 19.4 + (azar() - 0.5) * 0.0001, longitude: -99.15 - i * 0.00002, sector: 'O', rumbo: 270, t, espera: 10 });
  }
  if (descubrir(ps, () => []).semaforos.length) falsos++;
}
revisar('salidas al azar no se toman como semáforo', falsos === 0, falsos);

// Zonas escolares: sin clases en vacaciones y feriados de la SEP
const dia = (m: number, d: number, h = 9) => new Date(2026, m - 1, d, h);
revisar('martes 8 de diciembre: hay clases', horarioEscolar(dia(12, 8)));
revisar('22 de diciembre: vacaciones de invierno', sinClases(dia(12, 22)));
revisar('miércoles de Semana Santa 2026 (Pascua 5 de abril)', sinClases(dia(4, 1)));
revisar('lunes de Pascua 2026: sin clases', sinClases(dia(4, 6)));
revisar('20 de abril de 2026: ya hay clases', !sinClases(dia(4, 20)));
revisar('2 de febrero de 2026: feriado de la Constitución', sinClases(dia(2, 2)));
revisar('16 de marzo de 2026: feriado de Juárez', sinClases(dia(3, 16)) && !sinClases(dia(3, 17)));
revisar('20 de julio: vacaciones de verano', !horarioEscolar(dia(7, 20)));

// ---------- Aviso de la noche anterior ----------
const autoNoche = { digito: 5, holograma: '1' as const }; // engomado amarillo: no circula los lunes
revisar('lunes 14 dic 2026: no circula (normal)', motivoNoCircula(autoNoche, new Date(2026, 11, 14), null) === 'normal');
revisar('martes 15 dic 2026: sí circula', motivoNoCircula(autoNoche, new Date(2026, 11, 15), null) === null);
const conting: Contingencia = {
  activa: true,
  fase: 'I',
  contaminante: 'ozono',
  titulo: null,
  boletin: null,
  restricciones: { '2026-12-15': { reglas: { '1': [5, 6] }, engomado: 'amarillo', horario: '5:00 a 22:00' } },
};
revisar(
  'martes 15 dic con contingencia: no circula',
  motivoNoCircula(autoNoche, new Date(2026, 11, 15), conting) === 'contingencia',
);
revisar(
  'si el boletín no incluye tu placa, sí circulas aunque normalmente no',
  motivoNoCircula({ digito: 7, holograma: '1' }, new Date(2026, 11, 15), conting) === null,
);
revisar(
  'holograma 0 no se restringe en días normales',
  motivoNoCircula({ digito: 5, holograma: '0' }, new Date(2026, 11, 14), null) === null,
);

// ---------- Resumen semanal ----------
const hoySem = new Date(2026, 11, 14, 9).getTime();
const viajeSem = (diasAtras: number, minSem: number): ViajeMedido => ({
  t: hoySem - diasAtras * 86400000,
  km: 10,
  minutos: 30,
  minSemaforo: minSem,
  minDetenido: minSem + 3,
  semaforos: 12,
});
const sem = resumenSemana([viajeSem(1, 5), viajeSem(3, 7), viajeSem(9, 20)], hoySem);
revisar(
  'semana: 2 viajes, 20 km, 12 min en semáforos',
  !!sem && sem.viajes === 2 && sem.km === 20 && sem.minSemaforo === 12,
  sem,
);
revisar(
  'semana: 8 min menos en semáforos que la anterior',
  !!sem && sem.cambioSemaforo === -8 && textoSemana(sem).includes('8 min menos'),
  sem && textoSemana(sem),
);
revisar('semana sin viajes recientes: nada', resumenSemana([viajeSem(10, 5)], hoySem) === null);

// ---------- Búsquedas recientes ----------
const lugarR = (n: string, lat: number) => ({ nombre: n, detalle: '', latitude: lat, longitude: -99.13 });
let rec = [lugarR('A', 19.4), lugarR('B', 19.41)];
rec = conReciente(rec, lugarR('B otra vez', 19.4101));
revisar(
  'recientes: el repetido sube al principio sin duplicarse',
  rec.length === 2 && rec[0].nombre === 'B otra vez' && rec[1].nombre === 'A',
  rec,
);
for (let i = 0; i < 12; i++) rec = conReciente(rec, lugarR(`L${i}`, 19.3 + i * 0.01));
revisar('recientes: máximo 8', rec.length === 8, rec.length);

// ---------- Gasolina en el camino ----------
const conPrecio = GASOLINERAS.items.filter((g) => g.regular > 0);
const g0 = conPrecio[Math.floor(conPrecio.length / 2)];
// Ruta recta de 4 km que pasa justo por esa gasolinera
const rutaGas = crearLinea(
  Array.from({ length: 41 }, (_, i) => ({ latitude: g0.latitude + (i - 20) * 0.0009, longitude: g0.longitude })),
);
const sobre = gasolinerasSobreRuta(rutaGas, 'regular', 50);
revisar(
  'gasolineras sobre la ruta: encuentra la que está en el camino',
  sobre.some((g) => g.latitude === g0.latitude && g.longitude === g0.longitude),
  sobre.length,
);
revisar(
  'gasolineras sobre la ruta: de la más barata a la más cara',
  sobre.every((g, i) => i === 0 || sobre[i - 1].regular <= g.regular),
  sobre.map((g) => g.regular),
);
revisar('gasolineras sobre la ruta: por omisión, solo 3', gasolinerasSobreRuta(rutaGas, 'regular').length <= 3);

console.log(fallas ? `\n${fallas} pruebas fallaron` : '\nTodo bien');
process.exit(fallas ? 1 : 0);
