// Velocidad máxima en vías primarias de la CDMX (Datos Abiertos CDMX, SEMOVI, CC-BY-4.0).
// 80 km/h acceso controlado · 50 km/h ejes viales y arterias · 40 km/h carriles laterales.
// Ejecutar: npm run velocidades  → src/datos/velocidades.json
// Lee el shapefile (polilíneas, WGS84) sin dependencias y simplifica la geometría (~4 m).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { leerZip } from './lib/zip.mjs';

const ZIP =
  'https://datos.cdmx.gob.mx/dataset/cdcbc4d2-3422-4b17-bc5d-7c15ce773f2a/resource/13b6e84a-5f53-4e4b-9734-b4015545cd3d/download/13b6e84a-5f53-4e4b-9734-b4015545cd3d.zip';
const CACHE = new URL('../node_modules/.cache/cdmx/', import.meta.url);
mkdirSync(CACHE, { recursive: true });

const archivoZip = new URL('velocidades.zip', CACHE);
if (!existsSync(archivoZip)) {
  console.log('Descargando capa de velocidades…');
  const r = await fetch(ZIP);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  writeFileSync(archivoZip, Buffer.from(await r.arrayBuffer()));
}
const contenido = leerZip(readFileSync(archivoZip)).filter((a) => !a.nombre.includes('__MACOSX'));
const buscar = (ext) => {
  const a = contenido.find((x) => x.nombre.toLowerCase().endsWith(ext));
  if (!a) throw new Error(`El zip no trae ${ext}`);
  return a.datos;
};
const shp = buscar('.shp');
const dbf = buscar('.dbf');

// DBF: atributos
const n = dbf.readUInt32LE(4);
const largoEnc = dbf.readUInt16LE(8);
const largoReg = dbf.readUInt16LE(10);
const campos = [];
for (let o = 32; dbf[o] !== 0x0d; o += 32)
  campos.push({ nombre: dbf.toString('latin1', o, o + 11).replace(/\0.*$/, ''), largo: dbf[o + 16] });
const registros = [];
for (let i = 0; i < n; i++) {
  let o = largoEnc + i * largoReg + 1;
  const r = {};
  for (const c of campos) {
    r[c.nombre] = dbf.toString('latin1', o, o + c.largo).trim();
    o += c.largo;
  }
  registros.push(r);
}

// SHP: polilíneas (tipo 3), una por registro
const lineas = [];
for (let o = 100; o < shp.length; ) {
  const largo = shp.readInt32BE(o + 4) * 2;
  const tipo = shp.readInt32LE(o + 8);
  if (tipo === 3) {
    const nPartes = shp.readInt32LE(o + 44);
    const nPuntos = shp.readInt32LE(o + 48);
    const partes = [];
    for (let k = 0; k < nPartes; k++) partes.push(shp.readInt32LE(o + 52 + k * 4));
    const base = o + 52 + nPartes * 4;
    const pts = [];
    for (let k = 0; k < nPuntos; k++) pts.push([shp.readDoubleLE(base + k * 16 + 8), shp.readDoubleLE(base + k * 16)]);
    lineas.push(partes.map((ini, k) => pts.slice(ini, partes[k + 1] ?? nPuntos)));
  } else lineas.push([]);
  o += 8 + largo;
}

// Douglas-Peucker en metros
function simplificar(pts, tol = 4) {
  if (pts.length < 3) return pts;
  const k = Math.cos((pts[0][0] * Math.PI) / 180) * 111320;
  const xy = pts.map(([lat, lon]) => [lon * k, lat * 111320]);
  const guardar = new Array(pts.length).fill(false);
  guardar[0] = guardar[pts.length - 1] = true;
  const pila = [[0, pts.length - 1]];
  while (pila.length) {
    const [a, b] = pila.pop();
    const [ax, ay] = xy[a];
    const [bx, by] = xy[b];
    const L = Math.hypot(bx - ax, by - ay) || 1;
    let max = 0;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - xy[i][1]) - (ax - xy[i][0]) * (by - ay)) / L;
      if (d > max) (max = d), (idx = i);
    }
    if (max > tol) {
      guardar[idx] = true;
      pila.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => guardar[i]);
}

const r5 = (x) => Math.round(x * 1e5) / 1e5;
const tramos = [];
let puntos = 0;
registros.forEach((r, i) => {
  const vel = Number(r.vel_max);
  if (!vel) return;
  for (const parte of lineas[i] ?? []) {
    const s = simplificar(parte).map(([lat, lon]) => [r5(lat), r5(lon)]);
    if (s.length < 2) continue;
    puntos += s.length;
    tramos.push([vel, r.nombre, s.flat()]);
  }
});
writeFileSync(
  new URL('../src/datos/velocidades.json', import.meta.url),
  JSON.stringify({ actualizado: new Date().toISOString(), tramos }),
);
const porVel = {};
for (const [v] of tramos) porVel[v] = (porVel[v] ?? 0) + 1;
console.log(`${tramos.length} tramos (${puntos} puntos) por velocidad:`, porVel);
