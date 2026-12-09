// Prueba de navegación con datos reales: busca un destino, calcula rutas, cuenta semáforos
// y simula un coche recorriendo la ruta.   npx tsx scripts/probar-ruta.ts
import * as osm from '../src/datos/osm';
import { formatoDistancia, formatoDuracion, puntoEn } from '../src/nav/geometria';
import { iconoManiobra, textoManiobra } from '../src/nav/instrucciones';
import { Navegador } from '../src/nav/navegador';
import { esperaPromedio, semaforosEnRuta } from '../src/nav/semaforosEnRuta';
import { buscarLugares, calcularRutas } from '../src/nav/servicios';

async function main() {
const zocalo = { latitude: 19.4326, longitude: -99.1332 };
const [destino] = await buscarLugares('Ángel de la Independencia', zocalo);
console.log(`Destino: ${destino.nombre} (${destino.detalle})`);

const rutas = await calcularRutas(zocalo, destino);
console.log(`\n${rutas.length} rutas:`);
for (const [i, r] of rutas.entries()) {
  const sem = semaforosEnRuta(r.linea, osm.enRectangulo);
  const espera = sem.reduce((t) => t + esperaPromedio(), 0);
  console.log(
    `  ${i + 1}) ${formatoDuracion(r.duracion)} · ${formatoDistancia(r.distancia)} · ${sem.length} semáforos (~${formatoDuracion(espera)} en semáforos)`,
  );
}

const ruta = rutas[0];
console.log('\nIndicaciones de la ruta 1:');
for (const p of ruta.pasos) console.log(`  ${iconoManiobra(p)} ${formatoDistancia(p.a).padStart(7)}  ${textoManiobra(p)}`);

// Simula un coche a 10 m/s sobre la ruta con 4 m de ruido de GPS
console.log('\nSimulación de recorrido (cada 400 m):');
const nav = new Navegador(ruta);
const sem = semaforosEnRuta(ruta.linea, osm.enRectangulo);
let ultimoReporte = -400;
for (let a = 0; a <= ruta.linea.total + 20; a += 10) {
  const p = puntoEn(ruta.linea, a);
  const ruido = { latitude: p.latitude + (Math.random() - 0.5) * 7e-5, longitude: p.longitude + (Math.random() - 0.5) * 7e-5 };
  const pr = nav.actualizar(ruido);
  if (pr.fueraDeRuta) console.log('  ERROR: se marcó fuera de ruta');
  if (a - ultimoReporte >= 400 || pr.llego) {
    ultimoReporte = a;
    const sig = sem.find((s) => s.a > pr.a);
    console.log(
      `  real ${String(a).padStart(4)} m → estimado ${pr.a.toFixed(0).padStart(4)} m | en ${formatoDistancia(pr.distanciaPaso)}: ${textoManiobra(pr.paso)} | siguiente semáforo: ${sig ? formatoDistancia(sig.a - pr.a) : '—'}${pr.llego ? ' | LLEGÓ' : ''}`,
    );
    if (pr.llego) break;
  }
}

// Desvío: el coche se va 150 m fuera de la ruta
const nav2 = new Navegador(ruta);
const lejos = { latitude: zocalo.latitude + 0.0015, longitude: zocalo.longitude + 0.0015 };
let fuera = false;
for (let i = 0; i < 4; i++) fuera = nav2.actualizar(lejos).fueraDeRuta;
console.log(`\nDesvío de ~200 m detectado: ${fuera}`);
}

main();
