// Hechos de tránsito registrados por la SSC (Datos Abiertos CDMX, CC-BY-4.0), 2018–2024.
// Ejecutar: npm run hechos
//
// De aquí salen dos cosas:
//  1. src/datos/semaforos-ssc.json: cruces SEMAFORIZADOS según los policías que atendieron
//     choques ahí (columna "interseccion_semaforizada"). Solo los que no estaban ya en
//     OpenStreetMap/Mapillary, con al menos 2 reportes "SI" y mayoría de "SI" en ese cruce.
//  2. src/datos/cruces-peligrosos.json: cruces con más choques, atropellos y muertes (2021–2024),
//     para avisar al conductor y para el reporte a SEMOVI.
//
// Un cruce se identifica por el par de calles (punto_1, punto_2) y la alcaldía; su ubicación
// es la mediana de las coordenadas de sus reportes.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { objetosCsv } from './lib/csv.mjs';
import { Indice, dist, mediana, r6 } from './lib/geo.mjs';

const FUENTES = [
  // 2018–2023 (base ampliada) y 2024
  'https://datos.cdmx.gob.mx/dataset/a9afdb1b-80ed-4f6c-a34a-0200211e527e/resource/0555dd20-d921-4f76-aa8c-1a0689f48bce/download/0555dd20-d921-4f76-aa8c-1a0689f48bce.csv',
  'https://datos.cdmx.gob.mx/dataset/e5a4b451-46c8-4912-825d-3ceb60487e68/resource/27b88c58-e741-4526-bfd0-5200fe272f8d/download/27b88c58-e741-4526-bfd0-5200fe272f8d.csv',
];
const CACHE = new URL('../node_modules/.cache/cdmx/', import.meta.url);
mkdirSync(CACHE, { recursive: true });

const ES_CRUCE = new Set(['CRUZ', 'T', 'Y', 'RAMAS MULTIPLES', 'GLORIETA']);
const DESDE_PELIGRO = 2021;
const MIN_PELIGRO = 6; // choques en 4 años (≈1.5 por año)

async function bajar(url) {
  const archivo = new URL(url.split('/').pop(), CACHE);
  if (existsSync(archivo)) return readFileSync(archivo, 'utf8');
  console.log(`Descargando ${url.split('/').pop()}…`);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} en ${url}`);
  const texto = await r.text();
  writeFileSync(archivo, texto);
  return texto;
}

const limpiar = (s) =>
  (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\b(AV|AVENIDA|CALZ|CALZADA|CALLE|BLVD|BOULEVARD|PROL|PROLONGACION|CDA|CERRADA|C)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const anio = (f) => Number(f?.includes('-') ? f.slice(0, 4) : f?.slice(-4));
const titulo = (s) =>
  s
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(^|[\s(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

// ---------- Lectura ----------
const hechos = [];
for (const url of FUENTES) {
  for (const f of objetosCsv(await bajar(url))) {
    const lat = Number(f.latitud);
    const lon = Number(f.longitud);
    if (!(lat > 19.0 && lat < 19.65 && lon > -99.4 && lon < -98.9)) continue;
    const a = limpiar(f.punto_1);
    const b = limpiar(f.punto_2);
    const clave = a && b && b !== 'NA' && a !== b ? `${[a, b].sort().join(' | ')} @ ${limpiar(f.alcaldia)}` : null;
    hechos.push({
      lat,
      lon,
      anio: anio(f.fecha_evento),
      clave,
      nombre: a && b && b !== 'NA' ? `${titulo(f.punto_1)} y ${titulo(f.punto_2)}` : titulo(f.punto_1 ?? ''),
      semaforo: f.interseccion_semaforizada?.trim().toUpperCase(),
      cruce: ES_CRUCE.has(f.tipo_de_interseccion?.trim().toUpperCase()),
      atropello: /ATROPELLAD/i.test(f.tipo_evento ?? ''),
      muertos: Number(f.personas_fallecidas) || 0,
      heridos: Number(f.personas_lesionadas) || 0,
    });
  }
}
console.log(`${hechos.length} hechos de tránsito con coordenadas.`);

// ---------- Agrupa por cruce ----------
const grupos = new Map();
for (const h of hechos) {
  if (!h.clave) continue;
  if (!grupos.has(h.clave)) grupos.set(h.clave, []);
  grupos.get(h.clave).push(h);
}
function centro(lista) {
  const c = { lat: mediana(lista.map((h) => h.lat)), lon: mediana(lista.map((h) => h.lon)) };
  // Sin reportes mal ubicados (a más de 120 m de la mediana)
  const buenos = lista.filter((h) => dist(h, c) < 120);
  return buenos.length >= Math.max(1, lista.length / 2)
    ? { lat: mediana(buenos.map((h) => h.lat)), lon: mediana(buenos.map((h) => h.lon)), buenos }
    : null;
}
const nombreComun = (lista) => {
  const c = new Map();
  for (const h of lista) c.set(h.nombre, (c.get(h.nombre) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1])[0][0];
};

// ---------- 1. Cruces semaforizados ----------
const conocidos = new Indice();
const osm = JSON.parse(readFileSync(new URL('../src/datos/semaforos-zmvm.json', import.meta.url), 'utf8'));
const mly = JSON.parse(readFileSync(new URL('../src/datos/semaforos-mapillary.json', import.meta.url), 'utf8'));
for (const [, lat, lon] of [...osm.semaforos, ...mly.semaforos]) conocidos.agregar({ lat, lon });

const candidatos = [];
for (const lista of grupos.values()) {
  const enCruce = lista.filter((h) => h.cruce);
  const si = enCruce.filter((h) => h.semaforo === 'SI');
  const no = enCruce.filter((h) => h.semaforo === 'NO');
  if (si.length < 2 || si.length < no.length) continue;
  const c = centro(si);
  if (!c) continue;
  candidatos.push({ ...c, reportes: si.length });
}
candidatos.sort((a, b) => b.reportes - a.reportes);
const nuevos = [];
const indNuevos = new Indice();
let yaConocidos = 0;
for (const c of candidatos) {
  if (conocidos.cerca(c, 45).length) {
    yaConocidos++;
    continue;
  }
  if (indNuevos.cerca(c, 40).length) continue;
  nuevos.push(c);
  indNuevos.agregar(c);
}
const idDe = (p) => `${Math.round(p.lat * 1e5)}${Math.round(-p.lon * 1e5)}`;
writeFileSync(
  new URL('../src/datos/semaforos-ssc.json', import.meta.url),
  JSON.stringify({
    actualizado: new Date().toISOString(),
    semaforos: nuevos.map((c) => [idDe(c), r6(c.lat), r6(c.lon), c.reportes]),
  }),
);
console.log(
  `Semáforos: ${candidatos.length} cruces semaforizados según la SSC → ${yaConocidos} ya estaban en el mapa → ` +
    `${nuevos.length} NUEVOS guardados.`,
);

// ---------- 2. Cruces peligrosos ----------
const peligrosos = [];
for (const lista of grupos.values()) {
  const recientes = lista.filter((h) => h.anio >= DESDE_PELIGRO);
  const muertos = recientes.reduce((s, h) => s + h.muertos, 0);
  if (recientes.length < MIN_PELIGRO && !(muertos >= 2 && recientes.length >= 4)) continue;
  const c = centro(recientes);
  if (!c) continue;
  peligrosos.push({
    lat: c.lat,
    lon: c.lon,
    choques: recientes.length,
    atropellos: recientes.filter((h) => h.atropello).length,
    muertos,
    heridos: recientes.reduce((s, h) => s + h.heridos, 0),
    nombre: nombreComun(recientes),
  });
}
// Puntaje: un atropello pesa como 3 choques y una muerte como 10
const puntaje = (p) => p.choques + 2 * p.atropellos + 10 * p.muertos;
peligrosos.sort((a, b) => puntaje(b) - puntaje(a));
writeFileSync(
  new URL('../src/datos/cruces-peligrosos.json', import.meta.url),
  JSON.stringify({
    actualizado: new Date().toISOString(),
    periodo: `${DESDE_PELIGRO}–2024`,
    cruces: peligrosos.map((p) => [r6(p.lat), r6(p.lon), p.choques, p.atropellos, p.muertos, p.heridos, p.nombre]),
  }),
);
console.log(`Cruces peligrosos (${DESDE_PELIGRO}–2024, ≥${MIN_PELIGRO} choques o ≥2 muertes): ${peligrosos.length}`);
for (const p of peligrosos.slice(0, 8))
  console.log(`  ${p.nombre}: ${p.choques} choques, ${p.atropellos} atropellos, ${p.muertos} muertes`);
