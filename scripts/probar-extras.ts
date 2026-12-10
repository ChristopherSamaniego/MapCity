// Pruebas de la lógica sin red: detector de baches, recordatorios del auto, Hoy No Circula en el viaje,
// casetas, costo de gasolina, posible choque y viajes de siempre. Uso: npx tsx scripts/probar-extras.ts

import { DetectorBaches } from '../src/motor/baches';
import { recordatorios, textoPeriodos } from '../src/motor/tramites';
import {
  type Auto,
  estadoHoyNoCircula,
  hncEnViaje,
  motivoNoCircula,
  novedadCircula,
  type Revision,
  tarjetaCircula,
} from '../src/motor/hoyNoCircula';
import { resumenSemana, textoSemana, ViajeMedido } from '../src/datos/estadisticas';
import { conLugar, conReciente, lugarEn, lugarNuevo, migrarFijos, sinLugar } from '../src/datos/lugaresGuardados';
import { edificioEn } from '../src/mapa/edificio';
import { proximas, textoDias, textoHora12 } from '../src/motor/horarios';
import { conTablero, faltan, leerFecha, MANTENIMIENTO_INICIAL, type Mantenimiento, pendientesAuto } from '../src/motor/mantenimiento';
import { gasolinerasSobreRuta, GASOLINERAS } from '../src/datos/servicios';
import { desplazar } from '../src/motor/geo';
import { crearLinea } from '../src/nav/geometria';
import type { Contingencia } from '../src/datos/contingencia';
import { esCuota, PasoOsrm } from '../src/nav/servicios';
import { costoGasolina } from '../src/datos/servicios';
import * as osm from '../src/datos/osm';
import { Detector } from '../src/motor/detector';
import { claveSentido, cruceDe, estadoActual, estimarTodos, medidoPorSentido } from '../src/motor/estimador';
import { esperaPromedio } from '../src/nav/semaforosEnRuta';
import type { Evento } from '../src/motor/tipos';
import { limpiar } from '../src/motor/errores';
import { DetectorChoque } from '../src/motor/choque';
import { type Calle, type DatosCalles, pintarCalles, prepararCalles } from '../src/motor/calles';
import { codigo, CUADRO, type DatoFlujo, estimarRuta, franja, leerCodigo, MedidorFlujo } from '../src/motor/flujo';
import { conTrafico, factorHora, loQueFalta, paraLlegar, ritmoPropio } from '../src/motor/trafico';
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

// ---------- La tarjeta "¿circulo hoy?" y sus avisos ----------
{
  // El boletín real del 9 de diciembre de 2026 (miércoles)
  const real: Contingencia = {
    activa: true,
    fase: 'I',
    contaminante: 'ozono',
    titulo: null,
    boletin: { numero: 63, fecha: '2026-12-09', hora: '15:00', url: '' },
    restricciones: {
      '2026-12-09': {
        reglas: { '00': [3, 4], '0': [3, 4], '1': [1, 3, 4, 5, 7, 9], '2': [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
        engomado: 'rojo',
        horario: '5:00 a 22:00',
      },
    },
  };
  const sin: Contingencia = { ...real, activa: false, fase: null, contaminante: null, restricciones: {} };
  const mie = (h: number) => new Date(2026, 11, 9, h);
  const impar = { digito: 5, holograma: '1' as const };
  const par = { digito: 8, holograma: '1' as const };
  const tarjeta = (a: Auto, c: Contingencia | null, r: Revision, t = mie(12)) =>
    tarjetaCircula(a, estadoHoyNoCircula(a, t, c), c, r, t, c ? t.getTime() : null);
  revisar('al abrir, sin saber de la contingencia: nunca verde', tarjeta(impar, null, 'revisando').tono === 'neutro');
  revisar('sin internet: lo dice, no sale verde', tarjeta(impar, null, 'sinDato').tono === 'neutro');
  revisar('con lo guardado pero sin confirmar: no sale amarillo', tarjeta(par, real, 'revisando').tono === 'neutro');
  revisar('con contingencia y en la lista: rojo, aun sin confirmar', tarjeta(impar, real, 'revisando').tono === 'rojo');
  revisar('con contingencia y fuera de la lista: amarillo', tarjeta(par, real, 'confirmada').tono === 'ambar');
  revisar('confirmado sin contingencia: verde', tarjeta(par, sin, 'confirmada').tono === 'verde');
  revisar('no circulas más tarde (4:00): no sale verde', tarjeta({ digito: 3, holograma: '1' }, sin, 'confirmada', mie(4)).tono === 'ambar');
  revisar('eléctrico: verde sin esperar', tarjeta({ digito: 3, holograma: 'exento' }, null, 'revisando').tono === 'verde');
  revisar('sin placa: pide configurarla', tarjeta({ digito: null, holograma: null }, real, 'confirmada').tono === 'acento');

  const ayer = { activa: false, numero: 57, t: mie(8).getTime() };
  const antes = { activa: true, numero: 63, t: mie(8).getTime() };
  const conLista = (reglas: number[]): Contingencia => ({
    ...real,
    restricciones: { ...real.restricciones, '2026-12-10': { reglas: { '1': reglas }, engomado: null, horario: '5:00 a 22:00' } },
  });
  revisar('avisa: hoy no circulas', novedadCircula(impar, null, real, mie(6))?.clave === '2026-12-09:contingencia');
  revisar('avisa: se activó (y hoy sí circulas)', novedadCircula(par, ayer, real, mie(16))?.clave === 'activa:63');
  revisar('no repite si ya se sabía', novedadCircula(par, antes, real, mie(16)) === null);
  revisar('avisa: mañana no circulas', novedadCircula(par, antes, conLista([8]), mie(20))?.titulo.startsWith('Mañana no') === true);
  revisar('avisa: mañana sí circulas', novedadCircula(par, antes, conLista([1]), mie(20))?.clave === '2026-12-10:si');
  revisar('avisa: terminó la contingencia', novedadCircula(par, antes, sin, mie(19))?.clave === 'fin:63');
  revisar('terminó hace una semana: no es noticia', novedadCircula(par, { ...antes, t: mie(8).getTime() - 7 * 86400e3 }, sin, mie(19)) === null);
}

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

// ---------- Tus lugares ----------
const enMig = migrarFijos({ trabajo: lugarR('Reforma 222', 19.43), casa: { ...lugarR('Calle 5', 19.36), detalle: 'Agrícola' } });
revisar(
  'lugares: Casa y Trabajo de la versión anterior se conservan',
  enMig.map((l) => l.id).join() === 'casa,trabajo' && enMig[0].nombre === 'Casa' && enMig[0].detalle === 'Calle 5, Agrícola' && enMig[0].latitude === 19.36,
  enMig,
);
const gym = { ...lugarNuevo('l1', { latitude: 19.4, longitude: -99.1 }), nombre: 'Gimnasio' };
let mios = conLugar(conLugar([], gym), lugarNuevo('casa', { latitude: 19.36, longitude: -99.1 }));
revisar('lugares: Casa va primero', mios.map((l) => l.id).join() === 'casa,l1', mios);
mios = conLugar(mios, { ...mios[0], latitude: 19.37 });
revisar('lugares: mover Casa la reemplaza, no la duplica', mios.length === 2 && mios[0].latitude === 19.37, mios);
revisar('lugares: reconoce el que está en ese punto', lugarEn(mios, { latitude: 19.3701, longitude: -99.1 })?.id === 'casa');
revisar('lugares: lejos no hay ninguno', lugarEn(mios, { latitude: 19.38, longitude: -99.1 }) === null);
revisar('lugares: eliminar', sinLugar(mios, 'casa').length === 1);

// ---------- Llegar a tiempo ----------
const trabajo9 = { min: 9 * 60, dias: [1, 2, 3, 4, 5], desde: null, margen: 10 };
const mie = new Date(2026, 11, 9, 8, 0); // miércoles 8:00
const px = proximas(trabajo9, () => 30 * 60, 600, mie, 7);
revisar(
  'llegar a tiempo: hoy cuenta lo de hoy (lluvia); mañana no',
  px[0].salida.getHours() === 8 && px[0].salida.getMinutes() === 10 && px[1].salida.getMinutes() === 20,
  px,
);
revisar('llegar a tiempo: no avisa sábado ni domingo', px.every((x) => ![0, 6].includes(x.llegada.getDay())) && px.length === 6, px.length);
revisar('llegar a tiempo: si ya pasó la hora, sigue mañana', proximas(trabajo9, () => 60, 0, new Date(2026, 11, 9, 9, 30), 7)[0].llegada.getDate() === 10);
revisar(
  'llegar a tiempo: de madrugada, se sale la noche anterior',
  proximas({ ...trabajo9, min: 20 }, () => 3600, 0, new Date(2026, 11, 8, 12, 0), 2)[0].salida.getDate() === 8,
);
revisar('llegar a tiempo: textos', textoDias([1, 2, 3, 4, 5]) === 'lun a vie' && textoDias([0, 3]) === 'mié, dom' && textoHora12(0) === '12:00 a.m.' && textoHora12(785) === '1:05 p.m.');

// ---------- Tráfico de siempre ----------
const miercoles = (h: number, m = 0) => new Date(2026, 11, 9, h, m);
const dom = new Date(2026, 11, 13, 8, 0);
for (let d = 6; d <= 13; d++)
  for (let m = 0; m < 1440; m += 5) {
    const f = factorHora(new Date(2026, 11, d, 0, m));
    if (!(f >= 1 && f <= 2.1)) revisar('tráfico: factor razonable a toda hora', false, { d, m, f });
  }
revisar('tráfico: hora pico casi al doble, madrugada libre', factorHora(miercoles(18, 30)) === 2 && factorHora(miercoles(2)) === 1);
revisar('tráfico: domingo en la mañana mucho menos que entre semana', factorHora(dom) < 1.2 && factorHora(miercoles(8)) > 1.8);
const pico = conTrafico(1200, miercoles(18));
revisar('tráfico: 20 min a las 6 pm son ~39', pico > 37 * 60 && pico < 41 * 60, pico / 60);
const t9 = miercoles(9);
const ida = paraLlegar(1800, t9);
revisar(
  'tráfico: salir con lo calculado sí llega a la hora',
  Math.abs(conTrafico(1800, new Date(t9.getTime() - ida * 1000)) - ida) < 60,
  [ida, conTrafico(1800, new Date(t9.getTime() - ida * 1000))],
);
revisar('tráfico: cruzar la medianoche', Number.isFinite(conTrafico(7200, miercoles(23, 30))) && Number.isFinite(paraLlegar(7200, miercoles(0, 20))));
const conRitmo = (k: number, n: number): ViajeHecho[] =>
  Array.from({ length: n }, (_, i) => {
    const t = miercoles(8, i * 3);
    return { ...casa, nombre: null, dia: 3, min: 480, t: t.getTime(), est: 1200, dur: k * conTrafico(1200, t) };
  });
revisar('ritmo: con 2 viajes no aprende', ritmoPropio(conRitmo(1.4, 2)) === 1);
revisar('ritmo: aprende poco a poco', ritmoPropio(conRitmo(1.4, 4)) > 1.15 && ritmoPropio(conRitmo(1.4, 4)) < 1.25 && ritmoPropio(conRitmo(1.4, 20)) > 1.3);
const t8 = miercoles(8).getTime();
const aTiempo = loQueFalta(600, 600, t8, t8 + conTrafico(600, miercoles(8)) * 1000);
const lento = loQueFalta(600, 600, t8, t8 + 2 * conTrafico(600, miercoles(8)) * 1000);
revisar('en camino: vas como se esperaba', Math.abs(aTiempo - conTrafico(600, miercoles(8, 18))) < 30, aTiempo);
revisar('en camino: vas lento, llegas más tarde', lento > aTiempo * 1.4, lento / aTiempo);

// ---------- Tráfico propio ----------
// Un coche hacia el norte a 10 m/s durante 3 km; a la mitad, un tramo lento a 2 m/s
const manejar = (medidor: MedidorFlujo, desde: number, metros: number, vel: (m: number) => number) => {
  const out: DatoFlujo[] = [];
  let t = desde;
  for (let m = 0; m < metros; ) {
    const v = vel(m);
    m += v;
    t += 1000;
    out.push(...medidor.procesar({ ...desplazar({ latitude: 19.4, longitude: -99.15 }, 0, m), t, velocidad: v, rumbo: 0 }));
  }
  return out;
};
const inicioFlujo = miercoles(8, 2).getTime();
const datosFlujo = manejar(new MedidorFlujo(), inicioFlujo, 3000, (m) => (m > 1300 && m < 1700 ? 2 : 10));
revisar('flujo: mide hacia el norte y redondea la hora a 5 min', datosFlujo.length >= 8 && datosFlujo.every((d) => leerCodigo(d.dir).oct === 0 && d.t % 300000 === 0), datosFlujo);
revisar('flujo: nota el tramo lento', datosFlujo.some((d) => d.vel < 3) && datosFlujo.some((d) => d.vel > 9), datosFlujo.map((d) => d.vel));
const cuadroA = (m: number) => Math.floor(desplazar({ latitude: 19.4, longitude: -99.15 }, 0, m).latitude / CUADRO);
revisar(
  'flujo: no cuenta los primeros ni los últimos 500 m',
  Math.min(...datosFlujo.map((d) => d.i)) >= cuadroA(400) && Math.max(...datosFlujo.map((d) => d.i)) < cuadroA(2500),
  datosFlujo.map((d) => d.i),
);
revisar('flujo: a pie no cuenta', manejar(new MedidorFlujo(), inicioFlujo, 2500, () => 1.4).length === 0);
const lineaF = crearLinea(Array.from({ length: 31 }, (_, k) => desplazar({ latitude: 19.4, longitude: -99.15 }, 0, k * 100)));
const rutaF = { linea: lineaF, duracion: 300, velocidades: [{ hasta: 3000, v: 10 }] };
const sinDatos = estimarRuta(rutaF, 60, miercoles(8), 1, () => null);
revisar('flujo: sin datos da lo mismo que el tráfico de siempre', Math.abs(sinDatos.total - conTrafico(360, miercoles(8))) < 10 && !sinDatos.lentos.length, sinDatos.total);
const parada = estimarRuta(rutaF, 60, miercoles(8), 1, (i) => (i >= cuadroA(1300) && i <= cuadroA(1700) ? { v: 2, fuente: 'vivo' } : null));
revisar('flujo: un tramo parado alarga el viaje y se pinta', parada.total > sinDatos.total + 100 && parada.lentos.length === 1 && parada.lentos[0].nivel === 'pesado' && parada.vivo > 0.1, parada);
const rapida = estimarRuta(rutaF, 60, miercoles(8), 1, () => ({ v: 10, fuente: 'todos' }));
revisar('flujo: si está libre, tarda menos que lo estimado', rapida.total < sinDatos.total * 0.6 && rapida.medido === 1 && rapida.vivo === 0, rapida);
revisar('flujo: franjas', franja(miercoles(8)) === 'H8' && franja(dom) === 'D8' && franja(new Date(2026, 11, 12, 14)) === 'S14');

// ---------- Tráfico pintado en las calles ----------
revisar(
  'calles: el código guarda dirección y carril',
  [0, 3, 7].every((o) => [-4, 0, 4].every((c) => JSON.stringify(leerCodigo(codigo(o, c))) === JSON.stringify({ oct: o, carril: c }))) && codigo(7, 9) === 79 && codigo(0, -9) === 8,
);
// Tres calles paralelas a 50 m que van al norte (la de en medio es por la que se manejó) y una que cruza
const alNorte = (este: number, sentido = 1): Calle => ({
  clase: 'minor',
  sentido,
  puntos: [0, 1500, 3000].map((m) => desplazar(desplazar({ latitude: 19.4, longitude: -99.15 }, 90, este), 0, m)),
});
const cruce: Calle = { clase: 'primary', sentido: 0, puntos: [-500, 500].map((m) => desplazar(desplazar({ latitude: 19.4, longitude: -99.15 }, 0, 1500), 90, m)) };
const todoElMapa = { norte: 90, sur: -90, oeste: -180, este: 180 };
const porCuadro = (ds: DatoFlujo[]): DatosCalles => {
  const m: DatosCalles = new Map();
  for (const d of ds) m.set(`${d.i},${d.j}`, [...(m.get(`${d.i},${d.j}`) ?? []), { ...leerCodigo(d.dir), v: d.vel, vivo: true }]);
  return m;
};
const pintadas = pintarCalles([prepararCalles([alNorte(-50), alNorte(0), alNorte(50), cruce], todoElMapa)], porCuadro(datosFlujo));
const lonCalle = desplazar({ latitude: 19.4, longitude: -99.15 }, 0, 0).longitude;
revisar('calles: solo se pinta por la que pasaste', pintadas.length >= 3 && pintadas.every((l) => l.puntos.every((p) => Math.abs(p.longitude - lonCalle) < 1e-5)), pintadas.map((l) => l.puntos[0].longitude));
revisar('calles: el tramo lento sale de otro color', new Set(pintadas.map((l) => l.color)).size >= 2);
const contrario = pintarCalles([prepararCalles([alNorte(0, -1)], todoElMapa)], porCuadro(datosFlujo));
revisar('calles: no se pinta una calle que va al revés', contrario.length === 0);
const doble = pintarCalles([prepararCalles([alNorte(0, 0)], todoElMapa)], porCuadro(datosFlujo));
revisar('calles: en doble sentido se pinta solo tu lado', doble.length > 0 && doble.every((l) => l.desfase > 0 && l.puntos[0].latitude < l.puntos[l.puntos.length - 1].latitude));

// ---------- Fallas: sin nada que diga dónde estabas ----------
const limpio = limpiar('Error: falló https://router.project-osrm.org/route/v1/driving/-99.16317,19.42847;-99.1,19.5?x=1 en 19.42847, -99.16317');
revisar('fallas: se quitan coordenadas y direcciones', !/99\.16|19\.42/.test(limpio) && limpio.includes('router.project-osrm.org'), limpio);
revisar('fallas: se conserva el renglón del código', limpiar('at App (/var/containers/Bundle/ABC/main.jsbundle:1:24567)') === 'at App (main.jsbundle:1:24567)', limpiar('at App (/var/containers/Bundle/ABC/main.jsbundle:1:24567)'));

// ---------- Semáforos: lo medido se guarda junto por cruce y se usa ----------
const enCentro = osm.enRectangulo(19.4, -99.2, 19.45, -99.1);
const doblado = enCentro.find((s) => osm.conSuCruce([s.id]).length >= 3)!;
const delCruce = osm.conSuCruce([doblado.id]);
revisar('semáforos: los de un mismo cruce se miden juntos', new Set(delCruce.map(cruceDe)).size === 1 && delCruce.every((id) => osm.conSuCruce([id]).length === delCruce.length));
// Ciclo de 100 s: un coche cada ~25 min, cada uno medido en un semáforo distinto del mismo cruce y en dos sentidos
const baseL = new Date(2026, 11, 7).getTime();
const verdeEn = (dia: number, min: number, desfase: number) => baseL + dia * 86400e3 + (Math.floor((min * 60 - desfase) / 100) * 100 + desfase) * 1000;
const arr = (id: string, sector: 'N' | 'E', verde: number): Evento => ({ tipo: 'arranque', semaforoId: id, sector, t: verde + 4000, distancia: 10, espera: 40 });
const repartidos = [0, 1, 2].flatMap((d) =>
  [0, 13, 31, 55].flatMap((m, i) => [arr(delCruce[i % 3], 'N', verdeEn(d, 720 + m, 17)), arr(delCruce[(i + 1) % 3], 'E', verdeEn(d, 725 + m, 67))]),
);
const aLas = baseL + 2 * 86400e3 + 13.2 * 3600e3;
const pl = estimarTodos(repartidos, aLas).get(claveSentido(delCruce[2], 'N'));
revisar('semáforos: juntando el cruce salen los tiempos', pl?.ciclo === 100 && estadoActual(pl, verdeEn(2, 800, 17) + 5000).fase === 'verde', pl);
// Una sola persona, una vez al día, tres semanas
const diario = Array.from({ length: 19 }, (_, d) => d).filter((d) => d % 7 < 5).map((d) => arr(doblado.id, 'N', verdeEn(d, 750 + ((d * 7) % 20), 17)));
const unico = estimarTodos(diario, baseL + 21 * 86400e3 + 12.6 * 3600e3).get(claveSentido(doblado.id, 'N'));
revisar('semáforos: basta una persona que pase diario', unico?.ciclo === 100 && unico.fuente === 'historico', unico);
const alAzar = diario.map((e, i) => ({ ...e, t: e.t + ((i * 37) % 100) * 1000 }));
revisar('semáforos: si no hay patrón, no se inventan tiempos', estimarTodos(alAzar, baseL + 21 * 86400e3 + 12.6 * 3600e3).size === 0);
const med = medidoPorSentido(diario.slice(0, 3), baseL + 10 * 86400e3).get(claveSentido(doblado.id, 'N'));
revisar('semáforos: desde la primera vez se ve que aprende', med?.paradas === 3 && med.espera === 40, med);
revisar('semáforos: la espera medida cuenta para tu llegada', esperaPromedio() === 15 && esperaPromedio(undefined, med) > 24);
// Detenido casi encima del punto del mapa: avanzar 4 m en la fila no es cruzar
const luz = { id: 'x', latitude: 19.4, longitude: -99.15, tipo: 'vehicular' as const };
const detS = new Detector(() => [luz]);
let tS = 0;
const pasoS = (m: number, v: number) => detS.procesar({ ...desplazar(luz, 0, m), t: (tS += 1000), velocidad: v, rumbo: 0 });
for (let m = -60; m < -6; m += 6) pasoS(m, 6);
for (let i = 0; i < 20; i++) pasoS(-6, 0);
const enFila = [...pasoS(-4, 2), ...pasoS(-2, 2), ...pasoS(-2, 0)];
for (let i = 0; i < 20; i++) pasoS(-2, 0);
const alCruzar = [2, 6, 12, 20, 30].flatMap((m) => pasoS(m, 6));
revisar('semáforos: avanzar en la fila no cuenta como cruzar', enFila.length === 0 && alCruzar.length === 1, { enFila, alCruzar });

// ---------- Mantenimiento ----------
let mant: Mantenimiento = { ...MANTENIMIENTO_INICIAL, km: 300, servicios: { aceite: { cada: 10000, desde: 0 } } };
revisar('mantenimiento: lo que falta', faltan(mant, 'aceite') === 9700 && faltan(mant, 'frenos') === null);
mant = conTablero(mant, 45300);
revisar('mantenimiento: poner el tablero no cambia lo que falta', faltan(mant, 'aceite') === 9700, mant);
mant = conTablero(mant, 45500);
revisar('mantenimiento: corregirlo después sí suma', faltan(mant, 'aceite') === 9500, mant);
revisar('mantenimiento: avisa a 500 km y urge al pasarse', pendientesAuto({ ...mant, km: 54600 })[0]?.urgente === false && pendientesAuto({ ...mant, km: 55000 })[0]?.urgente === true && pendientesAuto(mant).length === 0);
revisar('mantenimiento: fechas', leerFecha('15/3/2027') === '2027-03-15' && leerFecha('31/02/2027') === null && leerFecha('hola') === null);
const conSeguro = { ...MANTENIMIENTO_INICIAL, seguro: '2026-12-11' };
revisar('mantenimiento: seguro por vencer y vencido', pendientesAuto(conSeguro, mie)[0]?.texto === 'Tu seguro vence en 2 días' && pendientesAuto(conSeguro, new Date(2026, 11, 12))[0]?.texto.includes('venció') === true && pendientesAuto(conSeguro, new Date(2026, 10, 1)).length === 0, pendientesAuto(conSeguro, mie));

// ---------- Edificio del destino ----------
const cuadro = (lat: number, lon: number, lado: number) => [
  [
    [lon, lat],
    [lon + lado, lat],
    [lon + lado, lat + lado],
    [lon, lat + lado],
    [lon, lat],
  ],
];
// Una colonia entera en una sola figura, como la mandan los mosaicos
const colonia: GeoJSON.Feature = {
  type: 'Feature',
  properties: { render_height: 9 },
  geometry: {
    type: 'MultiPolygon',
    coordinates: Array.from({ length: 50 }, (_, i) => cuadro(19.4 + i * 0.0003, -99.1, 0.0002)),
  },
};
const suyo = edificioEn([colonia], { latitude: 19.4031, longitude: -99.0999 });
const anillo = suyo?.geometry.type === 'Polygon' ? suyo.geometry.coordinates[0] : [];
revisar(
  'destino: de una colonia en una sola figura, solo su edificio',
  anillo.length === 5 && anillo.every(([x, y]) => Math.abs(y - 19.4031) < 0.00012 && Math.abs(x + 99.0999) < 0.00012) && suyo?.properties?.render_height === 9,
  suyo,
);
revisar('destino: en la calle no se pinta ninguno', edificioEn([colonia], { latitude: 19.40325, longitude: -99.0999 }) === null);
revisar(
  'destino: una manzana entera no se pinta',
  edificioEn([{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: cuadro(19.4, -99.1, 0.003) } }], {
    latitude: 19.401,
    longitude: -99.099,
  }) === null,
);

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
