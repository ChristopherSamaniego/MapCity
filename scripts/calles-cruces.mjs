// Brazos de calle de cada cruce peligroso, para pintarlos en el mapa en vez de un círculo.
// Ejecutar: npm run cruces:calles (después de `npm run hechos`, que baja src/datos/cruces-peligrosos.json).
//
// Para cada cruce se buscan en OpenStreetMap las calles que pasan a menos de ~30 m y se recorta
// cada una a unos metros antes y después del cruce.
//
// Salida: src/datos/cruces-calles.json → { brazos: { "lat,lon": [brazo, ...] } }, cada brazo en enteros de
// 1e-5°: [lat0, lon0, dLat1, dLon1, dLat2, dLon2, ...] (diferencias con el punto anterior; pesa ~3 veces menos).
// Calles © colaboradores de OpenStreetMap (ODbL).

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { overpass } from './lib/overpass.mjs';

const CACHE = new URL('../node_modules/.cache/cdmx/cruces-calles/', import.meta.url);
mkdirSync(CACHE, { recursive: true });
const LOTE = 80;
const BUSCAR = 35; // m: calles que pasan a esta distancia del punto del cruce
const BRAZO = 45; // m de calle a cada lado del cruce
const VIAS =
  'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link';

const cruces = JSON.parse(readFileSync(new URL('../src/datos/cruces-peligrosos.json', import.meta.url), 'utf8')).cruces;

async function callesDelLote(i, lote) {
  // La caché depende de los puntos del lote: si cambia la lista, no se reusan calles de otro lugar
  const huella = createHash('sha1')
    .update(JSON.stringify(lote.map((x) => [x[0], x[1]])))
    .digest('hex')
    .slice(0, 12);
  const archivo = new URL(`lote-${i}-${huella}.json`, CACHE);
  if (existsSync(archivo)) return JSON.parse(readFileSync(archivo, 'utf8'));
  const partes = lote.map(([lat, lon]) => `way(around:${BUSCAR},${lat},${lon})[highway~"^(${VIAS})$"];`).join('');
  const datos = await overpass(`[out:json][timeout:240];(${partes});out geom qt;`);
  const calles = datos.elements
    .filter((e) => e.type === 'way' && e.geometry?.length >= 2)
    .map((e) => e.geometry.map((g) => [g.lat, g.lon]));
  writeFileSync(archivo, JSON.stringify(calles));
  return calles;
}

/** Recorta la calle a ±BRAZO m del punto de la calle más cercano al cruce. */
function brazo(calle, [lat0, lon0]) {
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const xy = calle.map(([la, lo]) => [(lo - lon0) * kx, (la - lat0) * 111320]);
  const atras = (x, y) => [y / 111320 + lat0, x / kx + lon0];
  // Proyección del cruce (origen) sobre la calle
  let mejor = null;
  let s = 0;
  const acum = [0];
  for (let i = 1; i < xy.length; i++) {
    const [ax, ay] = xy[i - 1];
    const [bx, by] = xy[i];
    const L = Math.hypot(bx - ax, by - ay);
    const t = L ? Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / (L * L))) : 0;
    const d = Math.hypot(ax + t * (bx - ax), ay + t * (by - ay));
    if (!mejor || d < mejor.d) mejor = { d, s: s + t * L };
    s += L;
    acum.push(s);
  }
  if (!mejor || mejor.d > 25) return null;
  const desde = Math.max(0, mejor.s - BRAZO);
  const hasta = Math.min(s, mejor.s + BRAZO);
  if (hasta - desde < 15) return null;
  const en = (q) => {
    for (let i = 1; i < xy.length; i++)
      if (acum[i] >= q) {
        const t = (q - acum[i - 1]) / (acum[i] - acum[i - 1] || 1);
        return atras(xy[i - 1][0] + t * (xy[i][0] - xy[i - 1][0]), xy[i - 1][1] + t * (xy[i][1] - xy[i - 1][1]));
      }
    return calle[calle.length - 1];
  };
  const puntos = [en(desde)];
  for (let i = 0; i < calle.length; i++) if (acum[i] > desde && acum[i] < hasta) puntos.push(calle[i]);
  puntos.push(en(hasta));
  return puntos;
}

const compacto = (pts) => {
  const e = pts.map(([a, b]) => [Math.round(a * 1e5), Math.round(b * 1e5)]);
  return e.flatMap(([a, b], i) => (i ? [a - e[i - 1][0], b - e[i - 1][1]] : [a, b]));
};
const brazos = {};
let con = 0;
for (let i = 0; i * LOTE < cruces.length; i++) {
  const lote = cruces.slice(i * LOTE, (i + 1) * LOTE);
  let calles;
  try {
    calles = await callesDelLote(i, lote);
  } catch (e) {
    console.log(`Lote ${i}: ${e.message}`);
    continue;
  }
  for (const [lat, lon] of lote) {
    const lista = calles
      .map((c) => brazo(c, [lat, lon]))
      .filter(Boolean)
      .slice(0, 6)
      .map(compacto);
    if (!lista.length) continue;
    brazos[`${lat},${lon}`] = lista;
    con++;
  }
  process.stdout.write(`\rLote ${i + 1}/${Math.ceil(cruces.length / LOTE)} · ${con} cruces con calles`);
}
writeFileSync(
  new URL('../src/datos/cruces-calles.json', import.meta.url),
  JSON.stringify({ actualizado: new Date().toISOString(), brazos }),
);
console.log(`\n${con} de ${cruces.length} cruces con calles pintables`);
