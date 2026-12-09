// Semáforos detectados por la inteligencia artificial de Mapillary en fotos a nivel de calle.
// Cubre calles donde nadie ha marcado los semáforos a mano en OpenStreetMap.
//
// Requiere una llave gratuita: https://www.mapillary.com/dashboard/developers
//   (crear app → copiar el "Client Token", empieza con MLY|)
// Ponla en .env como:  MAPILLARY_TOKEN=MLY|...
// Ejecutar:  npm run semaforos:mapillary
//
// Usa las teselas vectoriales de Mapillary (z14, ~2.4 km por lado): la búsqueda por área de su
// API (map_features?bbox=) regresa vacío. Se bajan las teselas con algún semáforo de OSM y sus
// vecinas (toda la mancha urbana). Las teselas se guardan en node_modules/.cache/mapillary.
//
// Una intersección tiene varias cabezas de semáforo (cada esquina, de frente, de lado, de espaldas):
// se agrupan las que están a < 25 m entre sí y cada grupo es UN semáforo. Se descartan los grupos a
// menos de 40 m de uno de OSM y los vistos por última vez antes de 2018.
// Datos © Mapillary, licencia CC BY-SA 4.0.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { decodificar, tesela } from './mvt.mjs';

const TOKEN = process.env.MAPILLARY_TOKEN;
if (!TOKEN?.startsWith('MLY|')) {
  console.error('Falta MAPILLARY_TOKEN en .env (empieza con MLY|). Sácalo en https://www.mapillary.com/dashboard/developers');
  process.exit(1);
}

const Z = 14;
const SIMULTANEAS = 6;
const UNIR = 25; // m: cabezas del mismo cruce
const DIST_OSM = 40; // m
const DESDE = Date.parse("2018-01-01"); // los semáforos casi nunca se quitan; muchas fotos de la CDMX son de 2020
// Semáforos para coches. Se excluyen peatonales, ciclistas y "otros" (p. ej. de tren).
const ES_VEHICULAR = /^object--traffic-light--general-/;
const CACHE = new URL('../node_modules/.cache/mapillary/', import.meta.url);
mkdirSync(CACHE, { recursive: true });

const dist = (a, b) => {
  const dy = (a.lat - b.lat) * 111320;
  const dx = (a.lon - b.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
};

async function bajar(x, y, intentos = 4) {
  const archivo = new URL(`${x}-${y}.pbf`, CACHE);
  if (existsSync(archivo)) return new Uint8Array(readFileSync(archivo));
  const url = `https://tiles.mapillary.com/maps/vtp/mly_map_feature_point/2/${Z}/${x}/${y}?access_token=${encodeURIComponent(TOKEN)}`;
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(url);
      if (r.status === 401 || r.status === 403) throw Object.assign(new Error(`llave rechazada (${r.status})`), { fatal: true });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const buf = new Uint8Array(await r.arrayBuffer());
      writeFileSync(archivo, buf);
      return buf;
    } catch (e) {
      if (e.fatal || i === intentos - 1) throw e;
      await new Promise((res) => setTimeout(res, 2000 * 2 ** i));
    }
  }
}

// Teselas: las que tienen semáforos de OSM y sus 8 vecinas
const osm = JSON.parse(readFileSync(new URL('../src/datos/semaforos-zmvm.json', import.meta.url), 'utf8')).semaforos.map(
  ([, lat, lon]) => ({ lat, lon }),
);
const porBajar = new Set();
for (const p of osm) {
  const [x, y] = tesela(p.lat, p.lon, Z);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) porBajar.add(`${x + a}/${y + b}`);
}
const cola = [...porBajar].map((k) => k.split('/').map(Number));

const cabezas = [];
let hechos = 0;
let fallidos = 0;
async function trabajador() {
  while (cola.length) {
    const [x, y] = cola.pop();
    try {
      const capas = decodificar(await bajar(x, y), Z, x, y);
      for (const p of capas.point ?? []) {
        if (!ES_VEHICULAR.test(p.props.value) || !(p.props.last_seen_at >= DESDE)) continue;
        cabezas.push({ id: String(p.props.id), lat: p.lat, lon: p.lon });
      }
    } catch (e) {
      if (e.fatal) {
        console.error(e.message);
        process.exit(1);
      }
      fallidos++;
      console.log(`  tesela ${x}/${y} falló: ${e.message}`);
    }
    if (++hechos % 50 === 0) console.log(`  ${hechos}/${porBajar.size} teselas, ${cabezas.length} cabezas de semáforo…`);
  }
}
console.log(`Descargando ${porBajar.size} teselas de Mapillary…`);
await Promise.all(Array.from({ length: SIMULTANEAS }, trabajador));

// Un objeto puede aparecer en dos teselas vecinas (borde): se quita el repetido por id
const vistos = new Set();
const unicas = cabezas.filter((c) => !vistos.has(c.id) && vistos.add(c.id));

// Índice por celdas de ~55 m
const TAM = 0.0005;
const celda = (p) => [Math.floor(p.lat / TAM), Math.floor(p.lon / TAM)];
function indice(lista) {
  const m = new Map();
  lista.forEach((p, i) => {
    const k = celda(p).join(':');
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(i);
  });
  return m;
}
function vecinos(m, lista, p, radio) {
  const [i, j] = celda(p);
  const res = [];
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++) for (const q of m.get(`${a}:${b}`) ?? []) if (dist(p, lista[q]) < radio) res.push(q);
  return res;
}

// Agrupa cabezas del mismo cruce (unión de vecinas a < UNIR m)
const padre = unicas.map((_, i) => i);
const raiz = (i) => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
const indCab = indice(unicas);
unicas.forEach((p, i) => {
  for (const q of vecinos(indCab, unicas, p, UNIR)) padre[raiz(q)] = raiz(i);
});
const grupos = new Map();
unicas.forEach((p, i) => {
  const r = raiz(i);
  if (!grupos.has(r)) grupos.set(r, []);
  grupos.get(r).push(p);
});
const cruces = [...grupos.values()].map((g) => ({
  id: g.map((p) => p.id).sort()[0], // id estable: el menor del grupo
  lat: g.reduce((s, p) => s + p.lat, 0) / g.length,
  lon: g.reduce((s, p) => s + p.lon, 0) / g.length,
  cabezas: g.length,
}));

// Quita los que ya están en OpenStreetMap
const indOsm = indice(osm);
const nuevos = cruces.filter((c) => !vecinos(indOsm, osm, c, DIST_OSM).length);

const r6 = (x) => Math.round(x * 1e6) / 1e6;
writeFileSync(
  new URL('../src/datos/semaforos-mapillary.json', import.meta.url),
  JSON.stringify({ actualizado: new Date().toISOString(), semaforos: nuevos.map((p) => [p.id, r6(p.lat), r6(p.lon)]) }),
);
const solo1 = nuevos.filter((c) => c.cabezas === 1).length;
console.log(
  `\n${unicas.length} cabezas de semáforo → ${cruces.length} cruces → ${nuevos.length} que NO estaban en OpenStreetMap ` +
    `(${solo1} vistos con una sola cabeza).${fallidos ? ` ${fallidos} teselas fallaron: vuelve a correrlo.` : ''}`,
);
