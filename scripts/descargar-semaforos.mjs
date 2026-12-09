// Descarga los semáforos de la Zona Metropolitana del Valle de México desde OpenStreetMap
// y los guarda compactos dentro de la app:
//  - vehiculares:  highway=traffic_signals
//  - peatonales:   crossing=traffic_signals / crossing_signals=yes (también detienen coches)
// Los peatonales a menos de 30 m de uno vehicular se descartan (son el mismo cruce).
//
// Ejecutar de vez en cuando:  npm run semaforos
// O convertir una respuesta de Overpass ya descargada:  node scripts/descargar-semaforos.mjs archivo.json
// Datos © colaboradores de OpenStreetMap, licencia ODbL.

import { readFileSync, writeFileSync } from 'node:fs';

const ZMVM = '19.05,-99.45,19.95,-98.75'; // sur, oeste, norte, este
const SERVIDORES = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];
const consulta = `[out:json][timeout:200];(
node["highway"="traffic_signals"](${ZMVM});
node["crossing"="traffic_signals"](${ZMVM});
node["highway"="crossing"]["crossing_signals"="yes"](${ZMVM});
);out body qt;`;

let datos = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : null;
for (const url of datos ? [] : SERVIDORES) {
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'MapCity/0.1' },
      body: 'data=' + encodeURIComponent(consulta),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    datos = JSON.parse(await r.text()); // algunos espejos responden XML con error: aquí falla y se prueba otro
    console.log(`OK desde ${url}`);
    break;
  } catch (e) {
    console.log(`Falló ${url}: ${e.message.slice(0, 80)}`);
  }
}
if (!datos) throw new Error('Ningún servidor respondió; intenta más tarde');

if (datos.elements.some((e) => typeof e.lat !== "number")) throw new Error("La respuesta no trae coordenadas");

const r6 = (x) => Math.round(x * 1e6) / 1e6;
const dist = (a, b) => {
  const dy = (a.lat - b.lat) * 111320;
  const dx = (a.lon - b.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
};

const vehiculares = datos.elements.filter((e) => e.tags?.highway === 'traffic_signals');
const peatonales = datos.elements.filter((e) => e.tags?.highway !== 'traffic_signals');

// Índice en rejilla para descartar peatonales pegados a uno vehicular
const celda = (e) => `${Math.floor(e.lat / 0.001)}:${Math.floor(e.lon / 0.001)}`;
const rejilla = new Map();
for (const v of vehiculares) {
  const k = celda(v);
  if (!rejilla.has(k)) rejilla.set(k, []);
  rejilla.get(k).push(v);
}
const cercaDeVehicular = (p) => {
  const [i, j] = celda(p).split(':').map(Number);
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++)
      for (const v of rejilla.get(`${a}:${b}`) ?? []) if (dist(p, v) < 30) return true;
  return false;
};
const peatonalesSolos = peatonales.filter((p) => !cercaDeVehicular(p));

// Formato compacto: [idOSM, lat, lon, tipo]   tipo: 0 = vehicular, 1 = peatonal
const lista = [
  ...vehiculares.map((e) => [e.id, r6(e.lat), r6(e.lon), 0]),
  ...peatonalesSolos.map((e) => [e.id, r6(e.lat), r6(e.lon), 1]),
];
const salida = new URL('../src/datos/semaforos-zmvm.json', import.meta.url);
writeFileSync(salida, JSON.stringify({ actualizado: datos.osm3s?.timestamp_osm_base, semaforos: lista }));
console.log(
  `${vehiculares.length} vehiculares + ${peatonalesSolos.length} peatonales (de ${peatonales.length}; el resto ya estaba en un cruce) = ${lista.length}`,
);
