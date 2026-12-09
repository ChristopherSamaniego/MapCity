// Señales de tránsito detectadas por Mapillary en fotos de calle. Ejecutar: npm run senales
//
//  velocidad  límites de velocidad en calles secundarias (donde SEMOVI no publica datos)
//  alto       señales de ALTO: evitan confundir un alto con un semáforo al descubrir semáforos nuevos
//  escolar    señales de zona escolar (complementan el padrón de escuelas)
//  tope       señales de tope / reductor (complementan los topes de OpenStreetMap)
//
// Mismas teselas que semaforos:mapillary (z14 alrededor de la mancha urbana). Se ignoran las
// vistas por última vez antes de 2018 y se juntan las repetidas (mismo tipo a < 15 m).
// Datos © Mapillary, licencia CC BY-SA 4.0.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Indice } from './lib/geo.mjs';
import { decodificar, tesela } from './mvt.mjs';

const TOKEN = process.env.MAPILLARY_TOKEN;
if (!TOKEN?.startsWith('MLY|')) {
  console.error('Falta MAPILLARY_TOKEN en .env (empieza con MLY|).');
  process.exit(1);
}
const Z = 14;
const DESDE = Date.parse('2018-01-01');
const CACHE = new URL('../node_modules/.cache/mapillary-senales/', import.meta.url);
mkdirSync(CACHE, { recursive: true });
const r5 = (x) => Math.round(x * 1e5) / 1e5;

function clasificar(valor) {
  const v = valor.match(/^regulatory--maximum-speed-limit-(\d+)--/);
  if (v && Number(v[1]) >= 10 && Number(v[1]) <= 110) return ['velocidad', Number(v[1])];
  if (/^regulatory--stop--/.test(valor)) return ['alto'];
  if (/^warning--(school-zone|children)--/.test(valor)) return ['escolar'];
  if (/^warning--(road-bump|speed-bump|uneven-road)--/.test(valor)) return ['tope'];
  return null;
}

async function bajar(x, y, intentos = 4) {
  const archivo = new URL(`${x}-${y}.pbf`, CACHE);
  if (existsSync(archivo)) return new Uint8Array(readFileSync(archivo));
  const url = `https://tiles.mapillary.com/maps/vtp/mly_map_feature_traffic_sign/2/${Z}/${x}/${y}?access_token=${encodeURIComponent(TOKEN)}`;
  for (let i = 0; ; i++) {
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

const osm = JSON.parse(readFileSync(new URL('../src/datos/semaforos-zmvm.json', import.meta.url), 'utf8')).semaforos;
const porBajar = new Set();
for (const [, lat, lon] of osm) {
  const [x, y] = tesela(lat, lon, Z);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) porBajar.add(`${x + a}/${y + b}`);
}
const cola = [...porBajar].map((k) => k.split('/').map(Number));

const vistos = new Set();
const senales = { velocidad: [], alto: [], escolar: [], tope: [] };
let hechos = 0;
let fallidos = 0;
async function trabajador() {
  while (cola.length) {
    const [x, y] = cola.pop();
    try {
      for (const p of decodificar(await bajar(x, y), Z, x, y).traffic_sign ?? []) {
        const c = clasificar(p.props.value ?? '');
        if (!c || !(p.props.last_seen_at >= DESDE) || vistos.has(p.props.id)) continue;
        vistos.add(p.props.id);
        senales[c[0]].push({ lat: p.lat, lon: p.lon, v: c[1] });
      }
    } catch (e) {
      if (e.fatal) {
        console.error(e.message);
        process.exit(1);
      }
      fallidos++;
    }
    if (++hechos % 100 === 0) console.log(`  ${hechos}/${porBajar.size} teselas…`);
  }
}
console.log(`Descargando ${porBajar.size} teselas de señales de Mapillary…`);
await Promise.all(Array.from({ length: 6 }, trabajador));

// Junta repetidas: misma clase (y mismo valor) a < 15 m
const salida = { actualizado: new Date().toISOString() };
for (const [clase, lista] of Object.entries(senales)) {
  const ind = new Indice();
  const res = [];
  for (const s of lista) {
    if (ind.cerca(s, 15).some((q) => q.v === s.v)) continue;
    ind.agregar(s);
    res.push(s.v ? [r5(s.lat), r5(s.lon), s.v] : [r5(s.lat), r5(s.lon)]);
  }
  salida[clase] = res;
}
writeFileSync(new URL('../src/datos/senales.json', import.meta.url), JSON.stringify(salida));
const lim = {};
for (const [, , v] of salida.velocidad) lim[v] = (lim[v] ?? 0) + 1;
console.log(
  `Señales: ${salida.velocidad.length} de velocidad (${Object.entries(lim)
    .sort((a, b) => b[1] - a[1])
    .map(([v, n]) => `${v}: ${n}`)
    .join(', ')}), ${salida.alto.length} altos, ${salida.escolar.length} zonas escolares, ${salida.tope.length} topes.` +
    (fallidos ? ` ${fallidos} teselas fallaron: vuelve a correrlo.` : ''),
);
