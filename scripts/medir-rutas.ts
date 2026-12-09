// Mide cuánto tarda analizar una ruta larga (semáforos, cruces peligrosos, tianguis, encharcamientos) y
// compara la proyección rápida con la exacta.   npx tsx scripts/medir-rutas.ts
import * as osm from '../src/datos/osm';
import { encharcamientosEnRuta, tianguisEnRuta } from '../src/datos/camino';
import { crucesEnRectangulo } from '../src/datos/peligro';
import { cercaDeLinea, crearLinea, Linea, proyectar } from '../src/nav/geometria';
import { semaforosEnRuta } from '../src/nav/semaforosEnRuta';
import { Punto } from '../src/motor/tipos';

// ruta sintética de ~33 km en diagonal (noroeste a sureste) de la ciudad (un punto cada ~15 m, como OSRM)
function rutaLarga(): Linea {
  const pts: Punto[] = [];
  let lat = 19.55;
  let lon = -99.2;
  for (let i = 0; i < 2000; i++) {
    lat -= 0.00012;
    lon += 0.00008 + (Math.floor(i / 150) % 2 ? -1 : 1) * 0.00004;
    pts.push({ latitude: lat, longitude: lon });
  }
  return crearLinea(pts);
}

const linea = rutaLarga();
console.log(`ruta: ${(linea.total / 1000).toFixed(1)} km, ${linea.puntos.length} puntos`);

const medir = <T>(nombre: string, fn: () => T): T => {
  const t0 = performance.now();
  const r = fn();
  console.log(`${nombre}: ${(performance.now() - t0).toFixed(0)} ms`);
  return r;
};

const sems = medir('semáforos en la ruta', () => semaforosEnRuta(linea, osm.enRectangulo));
console.log(`  → ${sems.length} semáforos`);
const lats = linea.puntos.map((p) => p.latitude);
const lons = linea.puntos.map((p) => p.longitude);
const caja = [Math.min(...lats), Math.min(...lons), Math.max(...lats), Math.max(...lons)] as const;
const cruces = medir('cruces peligrosos', () => crucesEnRectangulo(...caja).filter((c) => cercaDeLinea(linea, c, 25) != null));
console.log(`  → ${cruces.length} cruces`);
medir('tianguis', () => tianguisEnRuta(linea, new Date(2026, 11, 6, 10)).length);
medir('encharcamientos', () => encharcamientosEnRuta(linea).length);

// La proyección rápida debe dar exactamente lo mismo que recorrer todos los tramos
let distintas = 0;
for (let k = 0; k < 3000; k++) {
  const p = { latitude: 19.3 + Math.random() * 0.3, longitude: -99.25 + Math.random() * 0.2 };
  const a = proyectar(linea, p);
  const b = proyectar(linea, p, 0, linea.puntos.length - 1, true);
  if (Math.abs(a.offset - b.offset) > 1e-6) distintas++;
}
console.log(`proyección rápida vs exacta: ${distintas} diferencias en 3000 puntos`);

// "Cerca de la línea" debe coincidir con la proyección exacta
let malas = 0;
for (let k = 0; k < 3000; k++) {
  const p = { latitude: 19.3 + Math.random() * 0.3, longitude: -99.25 + Math.random() * 0.2 };
  const sep = [12, 25, 300, 500][k % 4];
  const exacta = proyectar(linea, p, 0, linea.puntos.length - 1, true);
  const c = cercaDeLinea(linea, p, sep);
  if ((exacta.offset <= sep) !== (c != null) || (c && Math.abs(c.offset - exacta.offset) > 1e-6)) malas++;
}
console.log(`cerca de la línea vs exacta: ${malas} diferencias en 3000 puntos`);
if (distintas || malas) process.exit(1);
