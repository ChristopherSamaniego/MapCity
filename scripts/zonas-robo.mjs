// Zonas con robos con violencia a automovilistas. Ejecutar: npm run robos
//
// Fuente: Carpetas de investigación de la FGJ de la CDMX (Datos Abiertos CDMX, CC BY 4.0), archivo
// acumulado (~560 MB, llega a enero de 2025). Se cuentan los dos últimos años completos y solo los
// delitos en los que el conductor está en su auto: robo de vehículo con violencia, robo a conductor,
// a repartidor o transportista con su vehículo, etc. Los robos a auto estacionado (accesorios,
// autopartes, sin violencia) no cuentan: no dependen de por dónde manejas.
//
// Se agrupan en celdas de ~300 m y se guardan las que tienen al menos MIN_CASOS en los dos años.
// Salida: src/datos/zonas-robo.json  { fuente, desde, hasta, celda, zonas: [[lat, lon, casos, deNoche]] }
// (deNoche = casos entre las 20:00 y las 6:00; lat/lon = centro de la celda)

import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';

const URL_FGJ = 'https://archivo.datos.cdmx.gob.mx/FGJ/carpetas/carpetasFGJ_acumulado_2025_01.csv';
const CACHE = new URL('../node_modules/.cache/cdmx/', import.meta.url);
const ARCHIVO = new URL('fgj-acumulado.csv', CACHE);
const SALIDA = new URL('../src/datos/zonas-robo.json', import.meta.url);
const DESDE = '2023-01-01';
const HASTA = '2024-12-31';
const CELDA = 0.0027; // grados ≈ 300 m
const MIN_CASOS = 4; // en dos años: dos o más por año

const DELITOS = [
  /^ROBO DE VEHICULO DE SERVICIO (PARTICULAR|PÚBLICO|PUBLICO|DE TRANSPORTE|OFICIAL) CON VIOLENCIA$/,
  /^ROBO A PASAJERO \/ CONDUCTOR DE VEHICULO CON VIOLENCIA$/,
  /^ROBO A TRANSEUNTE CONDUCTOR DE TAXI PUBLICO Y PRIVADO CON VIOLENCIA$/,
  /^ROBO A (REPARTIDOR|TRANSEUNTE|TRANSPORTISTA) Y VEHICULO( PESADO)? CON VIOLENCIA$/,
  /^PRIV\. ILEGAL DE LA LIB\. Y ROBO DE VEHICULO$/,
  /^LESIONES INTENCIONALES Y ROBO DE VEHICULO$/,
  /^VIOLACION EQUIPARADA Y ROBO DE VEHICULO$/,
];

/** Separa una línea CSV respetando comillas. */
function campos(linea) {
  const out = [];
  let actual = '';
  let comillas = false;
  for (let i = 0; i < linea.length; i++) {
    const ch = linea[i];
    if (ch === '"') {
      if (comillas && linea[i + 1] === '"') {
        actual += '"';
        i++;
      } else comillas = !comillas;
    } else if (ch === ',' && !comillas) {
      out.push(actual);
      actual = '';
    } else actual += ch;
  }
  out.push(actual);
  return out;
}

if (!existsSync(ARCHIVO)) {
  mkdirSync(CACHE, { recursive: true });
  console.log('Descargando carpetas de investigación de la FGJ (~560 MB)…');
  const r = await fetch(URL_FGJ);
  if (!r.ok) throw new Error(`FGJ: HTTP ${r.status}`);
  await pipeline(Readable.fromWeb(r.body), createWriteStream(ARCHIVO));
}

const rl = createInterface({ input: createReadStream(ARCHIVO) });
let cabecera = null;
const celdas = new Map();
let total = 0;
for await (const linea of rl) {
  if (!cabecera) {
    cabecera = Object.fromEntries(campos(linea).map((c, i) => [c, i]));
    continue;
  }
  const c = campos(linea);
  const fecha = c[cabecera.fecha_hecho];
  if (!fecha || fecha < DESDE || fecha > HASTA) continue;
  const delito = c[cabecera.delito]?.trim();
  if (!DELITOS.some((re) => re.test(delito))) continue;
  const lat = Number(c[cabecera.latitud]);
  const lon = Number(c[cabecera.longitud]);
  if (!(lat > 19.05 && lat < 19.6 && lon > -99.4 && lon < -98.9)) continue;
  const hora = Number((c[cabecera.hora_hecho] ?? '').slice(0, 2));
  const clave = `${Math.floor(lat / CELDA)},${Math.floor(lon / CELDA)}`;
  const z = celdas.get(clave) ?? { casos: 0, noche: 0, lat: 0, lon: 0 };
  z.casos++;
  if (hora >= 20 || hora < 6) z.noche++;
  z.lat += lat;
  z.lon += lon;
  celdas.set(clave, z);
  total++;
}

const r5 = (x) => Math.round(x * 1e5) / 1e5;
// El punto de cada zona es el promedio de sus casos (no la esquina de la celda)
const zonas = [...celdas.values()]
  .filter((z) => z.casos >= MIN_CASOS)
  .map((z) => [r5(z.lat / z.casos), r5(z.lon / z.casos), z.casos, z.noche])
  .sort((a, b) => b[2] - a[2]);

writeFileSync(
  SALIDA,
  JSON.stringify({
    fuente: 'Carpetas de investigación FGJ CDMX (Datos Abiertos CDMX, CC BY 4.0)',
    desde: DESDE,
    hasta: HASTA,
    celda: 300,
    zonas,
  }),
);
const enZonas = zonas.reduce((s, z) => s + z[2], 0);
console.log(
  `${total} robos con violencia a automovilistas; ${zonas.length} zonas con ${MIN_CASOS}+ casos ` +
    `(${Math.round((enZonas / total) * 100)}% de los casos). Máximo: ${zonas[0]?.[2]} en ${zonas[0]?.[0]},${zonas[0]?.[1]}`,
);
