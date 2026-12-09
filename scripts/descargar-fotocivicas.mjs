// Cámaras y radares de fotocívicas de la CDMX (Datos Abiertos CDMX, SSC, licencia CC-BY-4.0).
// Ejecutar: npm run fotocivicas  → src/datos/fotocivicas.json
//
// El CSV oficial trae los acentos rotos ("R?o"). Se reparan con las palabras del GeoJSON
// "informacion-fotocivicas" del mismo portal, que sí está bien codificado.

import { writeFileSync } from 'node:fs';
import { filasCsv } from './lib/csv.mjs';

const CSV =
  'https://datos.cdmx.gob.mx/dataset/f5932908-edbd-4983-bbf0-be482b6b8d80/resource/04641e2e-8eaa-4637-9f9c-388fc6e683b1/download/04641e2e-8eaa-4637-9f9c-388fc6e683b1.csv';
const GEOJSON =
  'https://datos.cdmx.gob.mx/dataset/c38fb479-6bc0-4485-81e7-0cac80d48c41/resource/7d96ccd6-7c3d-409e-974c-930c2b958e31/download/puntos_fotocivicas.geojson';

// Sentido de circulación vigilado → sector hacia el que avanza el coche
const SECTOR = { 'norte a sur': 'S', 'sur a norte': 'N', 'oriente a poniente': 'O', 'poniente a oriente': 'E' };

const [csv, geo] = await Promise.all([
  fetch(CSV).then((r) => r.text()),
  fetch(GEOJSON)
    .then((r) => r.json())
    .catch(() => ({ features: [] })),
]);

// Diccionario de palabras bien escritas (con acentos) para reparar las del CSV
const palabras = new Set(
  geo.features
    .flatMap((f) => [f.properties.calle1, f.properties.calle2])
    .filter(Boolean)
    .join(' ')
    .split(/[^\p{L}]+/u)
    .filter((p) => /[^\x00-\x7f]/.test(p)),
);
const comunes = ['Río', 'José', 'María', 'Lázaro', 'Cárdenas', 'Benjamín', 'Médico', 'Circunvalación', 'Revolución', 'Insurgentes', 'Tenochtitlán'];
for (const p of comunes) palabras.add(p);
const reparar = (texto) =>
  texto.replace(/[\p{L}]*\?[\p{L}?]*/gu, (w) => {
    const re = new RegExp(`^${w.replace(/\?/g, '.')}$`, 'iu');
    for (const p of palabras) if (re.test(p)) return p;
    return w.replace(/\?/g, '');
  });

const [enc, ...filas] = filasCsv(csv.replace(/^﻿/, ''));
const col = (n) => enc.findIndex((h) => h.trim().toLowerCase() === n);
const [iVia, iUbic, iSent, iLat, iLon] = ['via_princi', 'ubicacion', 'sentido', 'latitud', 'longitud'].map(col);
if ([iVia, iUbic, iSent, iLat, iLon].some((i) => i < 0)) throw new Error(`Columnas inesperadas: ${enc.join(',')}`);

const camaras = [];
for (const f of filas) {
  const lat = Number(f[iLat]);
  const lon = Number(f[iLon]);
  if (!(lat > 19 && lat < 19.7 && lon > -99.4 && lon < -98.9)) continue;
  const sector = SECTOR[f[iSent]?.trim().toLowerCase().replace(/\s+/g, ' ')] ?? '';
  const nombre = reparar((f[iUbic] || f[iVia] || '').trim().replace(/\s+/g, ' '));
  camaras.push([Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6, sector, nombre]);
}

writeFileSync(
  new URL('../src/datos/fotocivicas.json', import.meta.url),
  JSON.stringify({ actualizado: new Date().toISOString(), camaras }),
);
const quedan = camaras.filter((c) => c[3].includes('?')).length;
console.log(`${camaras.length} cámaras guardadas (${camaras.filter((c) => c[2]).length} con sentido).${quedan ? ` ${quedan} nombres sin reparar.` : ''}`);
console.log(camaras.slice(0, 4).map((c) => c.join(' | ')).join('\n'));
