// Tramos de calle que ocupa cada tianguis (posibles calles cerradas). Ejecutar: npm run tianguis:calles
// (después de `npm run extras`, que baja src/datos/tianguis.json).
//
// El dato oficial de la CDMX solo trae un punto y un texto como "AV. CHICAGO ENTRE URANO Y JUPITER".
// Aquí se busca esa calle en OpenStreetMap cerca del punto, los cruces con las dos calles
// mencionadas, y se toma el camino por la calle principal entre ambos cruces. Si no se encuentran
// los cruces, se marca un tramo aproximado de ~300 m sobre la calle principal, centrado en el punto;
// si ni la calle aparece, sobre la calle con nombre más cercana (a menos de 60 m).
//
// Salida: src/datos/tianguis-calles.json → { lineas: { "lat,lon": { exacto, dudoso?, puntos: [[lat, lon], ...] } } }
// `dudoso`: el nombre no apareció en OSM y se usó la única calle pegada al punto.
// Calles © colaboradores de OpenStreetMap (ODbL).

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dist } from './lib/geo.mjs';
import { overpass } from './lib/overpass.mjs';
import { repararTexto } from './lib/texto.mjs';

const CACHE = new URL('../node_modules/.cache/cdmx/tianguis-calles/', import.meta.url);
mkdirSync(CACHE, { recursive: true });
const RADIO = 550; // m alrededor de cada tianguis para buscar calles
const LOTE = 50; // tianguis por consulta a Overpass
const MAX_TRAMO = 2500; // m
const MEDIO_APROX = 150; // m a cada lado del punto en el tramo aproximado
const VIAS =
  'primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|service|trunk|primary_link|secondary_link|tertiary_link|road';

const tianguis = JSON.parse(readFileSync(new URL('../src/datos/tianguis.json', import.meta.url), 'utf8')).tianguis;

// ---------- Nombres ----------
const reparar = repararTexto;
const normal = (s) =>
  reparar(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[.,;:"'()#/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const VACIAS = new Set(
  'CALLE C AV AVE AVENIDA CALZ CALZADA CDA CERRADA PRIV PRIVADA AND ANDADOR EJE BLVD BOULEVARD BULEVAR PROL PROLONGACION CJON CALLEJON RET RETORNO DE DEL LA LAS LOS EL Y E GRAL GENERAL LIC DR ING PROF CIRCUITO CTO PASEO CARR CARRETERA CAMINO VIA COL COLONIA'.split(
    ' ',
  ),
);
const fichas = (s) =>
  normal(s)
    .split(' ')
    .filter((t) => t && !VACIAS.has(t));

/** ¿El nombre del tianguis (`buscado`) corresponde al de la calle de OSM? */
function coincide(buscado, osm) {
  const b = fichas(buscado);
  const o = fichas(osm);
  if (!b.length || !o.length) return false;
  // Nombres cortos como "Calle A" o "Calle 4" (= "Avenida 4"): basta con que sean las mismas palabras
  if (b.length === o.length && b.every((t) => o.includes(t))) return true;
  let ok = 0;
  let fuerte = false;
  for (const t of b) {
    const hay = o.some((x) => x === t || (t.length >= 3 && x.startsWith(t)) || (t.length === 1 && x[0] === t));
    if (hay) {
      ok++;
      if (t.length >= 3 || /^\d+$/.test(t)) fuerte = true;
    }
  }
  if (fuerte && ok / b.length >= 0.6) return true;
  // El texto trae palabras de más (colonia, municipio): basta con que todo el nombre de OSM esté en él
  return o.every((x) => b.some((t) => t === x || (t.length >= 3 && x.startsWith(t)))) && o.some((x) => x.length >= 4);
}

/**
 * "X ENTRE A Y B" → { principal: X, cruces: [A, B] }. También "ENT.", "X DE A A B", "X DESDE A HASTA B",
 * "X / A HASTA B", "X ESQ. A" y "X Y A" (esquina).
 */
function interpretar(texto) {
  const previo = reparar(texto)
    .toUpperCase()
    .replace(/\bS\/N\b/g, ' ')
    .replace(/\s*[/,;]\s*/g, ' Y ')
    .replace(/\s+(COL|COLONIA|CP|C P)\b.*$/, '');
  const t = normal(previo).replace(/ ENT /g, ' ENTRE ');
  let m = t.match(/^(.+?) ENTRE (.+)$/);
  if (m) return { principal: m[1], cruces: m[2].split(/ Y | E /).slice(0, 2) };
  m = t.match(/^(.+?) (?:DESDE|DE|Y) (.+?) (?:HASTA|A) (.+)$/);
  if (m) return { principal: m[1], cruces: [m[2], m[3]] };
  m = t.match(/^(.+?) ESQ(?:UINA)? (?:CON )?(.+)$/);
  if (m) return { principal: m[1], cruces: [m[2]] };
  m = t.match(/^(.+?) Y (.+)$/);
  if (m) return { principal: m[1], cruces: [m[2]] };
  return { principal: t, cruces: [] };
}

// ---------- Calles de OSM ----------
async function callesDelLote(i, lote) {
  // La caché depende de los puntos del lote: si cambia la lista, no se reusan calles de otro lugar
  const huella = createHash('sha1')
    .update(JSON.stringify(lote.map((x) => [x[0], x[1]])))
    .digest('hex')
    .slice(0, 12);
  const archivo = new URL(`lote-${i}-${huella}.json`, CACHE);
  if (existsSync(archivo)) return JSON.parse(readFileSync(archivo, 'utf8'));
  const partes = lote.map(([lat, lon]) => `way(around:${RADIO},${lat},${lon})[highway~"^(${VIAS})$"][name];`).join('');
  const datos = await overpass(`[out:json][timeout:240];(${partes});out geom qt;`);
  const calles = datos.elements
    .filter((e) => e.type === 'way' && e.geometry?.length >= 2)
    .map((e) => ({ id: e.id, nombre: e.tags.name, puntos: e.geometry.map((g) => [g.lat, g.lon]) }));
  writeFileSync(archivo, JSON.stringify(calles));
  return calles;
}

const k = ([lat, lon]) => `${lat.toFixed(6)},${lon.toFixed(6)}`;
const d = (a, b) => dist({ lat: a[0], lon: a[1] }, { lat: b[0], lon: b[1] });

/** Grafo de la calle principal: nodo → vecinos con distancia. */
function grafo(calles) {
  const g = new Map();
  const nodo = new Map();
  for (const c of calles)
    for (let i = 1; i < c.puntos.length; i++) {
      const a = c.puntos[i - 1];
      const b = c.puntos[i];
      const ka = k(a);
      const kb = k(b);
      nodo.set(ka, a);
      nodo.set(kb, b);
      const w = d(a, b);
      if (!g.has(ka)) g.set(ka, []);
      if (!g.has(kb)) g.set(kb, []);
      g.get(ka).push([kb, w]);
      g.get(kb).push([ka, w]);
    }
  return { g, nodo };
}

/** Camino más corto entre dos nodos (Dijkstra simple; los grafos son chicos). */
function camino({ g, nodo }, desde, hasta) {
  const distancia = new Map([[desde, 0]]);
  const previo = new Map();
  const abiertos = new Set([desde]);
  while (abiertos.size) {
    let u = null;
    for (const x of abiertos) if (u == null || distancia.get(x) < distancia.get(u)) u = x;
    abiertos.delete(u);
    if (u === hasta) break;
    if (distancia.get(u) > MAX_TRAMO) return null;
    for (const [v, w] of g.get(u) ?? []) {
      const nd = distancia.get(u) + w;
      if (nd < (distancia.get(v) ?? Infinity)) {
        distancia.set(v, nd);
        previo.set(v, u);
        abiertos.add(v);
      }
    }
  }
  if (!distancia.has(hasta)) return null;
  const ruta = [hasta];
  while (ruta[0] !== desde) ruta.unshift(previo.get(ruta[0]));
  return { puntos: ruta.map((x) => nodo.get(x)), metros: distancia.get(hasta) };
}

/** Nodo de la calle principal más cercano a un punto. */
function masCercano({ nodo }, p) {
  let mejor = null;
  for (const [kk, q] of nodo) if (!mejor || d(p, q) < mejor[1]) mejor = [kk, d(p, q)];
  return mejor;
}

/** Distancia en metros de un punto a una línea (por segmentos, no solo vértices). */
function distALinea(p, puntos) {
  const kx = 111320 * Math.cos((p[0] * Math.PI) / 180);
  const xy = puntos.map(([la, lo]) => [(lo - p[1]) * kx, (la - p[0]) * 111320]);
  let min = Infinity;
  for (let i = 1; i < xy.length; i++) {
    const [ax, ay] = xy[i - 1];
    const [bx, by] = xy[i];
    const L2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = L2 ? Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / L2)) : 0;
    min = Math.min(min, Math.hypot(ax + t * (bx - ax), ay + t * (by - ay)));
  }
  return min;
}

/** Tramo aproximado: ~150 m a cada lado del punto sobre la calle más cercana. */
function tramoAproximado(principales, p, maximo = 120) {
  let mejor = null;
  for (const c of principales)
    c.puntos.forEach((q, i) => {
      if (!mejor || d(p, q) < mejor.dist) mejor = { c, i, dist: d(p, q) };
    });
  if (!mejor || mejor.dist > maximo) return null;
  const { c, i } = mejor;
  const atras = [c.puntos[i]];
  for (let j = i - 1, m = 0; j >= 0 && m < MEDIO_APROX; j--) {
    m += d(c.puntos[j], c.puntos[j + 1]);
    atras.unshift(c.puntos[j]);
  }
  const adelante = [];
  for (let j = i + 1, m = 0; j < c.puntos.length && m < MEDIO_APROX; j++) {
    m += d(c.puntos[j], c.puntos[j - 1]);
    adelante.push(c.puntos[j]);
  }
  const puntos = [...atras, ...adelante];
  return puntos.length >= 2 ? puntos : null;
}

function trazar([lat, lon, , , , texto], calles) {
  const p = [lat, lon];
  const { principal, cruces } = interpretar(texto);
  const cercanas = calles.filter((c) => c.puntos.some((q) => d(p, q) < RADIO));
  const principales = cercanas.filter((c) => coincide(principal, c.nombre));
  // Sin calle con ese nombre: tramo sobre la calle más cercana, pero solo si no hay duda. Si el punto
  // cae en una esquina (dos calles a distancia parecida) no se sabe cuál es y es mejor no pintar nada.
  if (!principales.length) {
    const porNombre = new Map();
    for (const c of cercanas) {
      const m = distALinea(p, c.puntos);
      if (m < (porNombre.get(c.nombre)?.m ?? Infinity)) porNombre.set(c.nombre, { m, c });
    }
    const [a, b] = [...porNombre.values()].sort((x, y) => x.m - y.m);
    if (!a || a.m > 40 || (b && b.m < a.m + 20)) return null;
    const aprox = tramoAproximado(
      cercanas.filter((c) => c.nombre === a.c.nombre),
      p,
      60,
    );
    return aprox ? { exacto: false, dudoso: true, puntos: aprox } : null;
  }
  const red = grafo(principales);
  // Cruces: nodos compartidos entre la calle principal y cada calle mencionada
  const puntosCruce = cruces
    .map((nombre) => {
      const claves = new Set(
        cercanas.filter((c) => !principales.includes(c) && coincide(nombre, c.nombre)).flatMap((c) => c.puntos.map(k)),
      );
      let mejor = null;
      for (const kk of claves)
        if (red.nodo.has(kk)) {
          const dd = d(p, red.nodo.get(kk));
          if (dd < RADIO && (!mejor || dd < mejor[1])) mejor = [kk, dd];
        }
      return mejor?.[0] ?? null;
    })
    .filter(Boolean);
  if (puntosCruce.length >= 2 && puntosCruce[0] !== puntosCruce[1]) {
    const c = camino(red, puntosCruce[0], puntosCruce[1]);
    if (c && c.metros >= 30) return { exacto: true, puntos: c.puntos };
  }
  if (puntosCruce.length >= 1) {
    const cerca = masCercano(red, p);
    if (cerca && cerca[1] < 120) {
      const c = camino(red, puntosCruce[0], cerca[0]);
      if (c && c.metros >= 60 && c.metros <= 1500) return { exacto: false, puntos: c.puntos };
    }
  }
  const aprox = tramoAproximado(principales, p);
  return aprox ? { exacto: false, puntos: aprox } : null;
}

// ---------- Principal ----------
const r5 = (x) => Math.round(x * 1e5) / 1e5;
const lineas = {};
let exactos = 0;
let aproximados = 0;
for (let i = 0; i * LOTE < tianguis.length; i++) {
  const lote = tianguis.slice(i * LOTE, (i + 1) * LOTE);
  let calles;
  try {
    calles = await callesDelLote(i, lote);
  } catch (e) {
    console.log(`Lote ${i}: ${e.message}`);
    continue;
  }
  for (const t of lote) {
    const r = trazar(t, calles);
    if (!r) continue;
    r.exacto ? exactos++ : aproximados++;
    lineas[`${t[0]},${t[1]}`] = {
      exacto: r.exacto,
      ...(r.dudoso ? { dudoso: true } : {}),
      puntos: r.puntos.map(([a, b]) => [r5(a), r5(b)]),
    };
  }
  process.stdout.write(
    `\rLote ${i + 1}/${Math.ceil(tianguis.length / LOTE)} · ${exactos} exactos, ${aproximados} aproximados`,
  );
}
writeFileSync(
  new URL('../src/datos/tianguis-calles.json', import.meta.url),
  JSON.stringify({ actualizado: new Date().toISOString(), lineas }),
);
console.log(`\n${Object.keys(lineas).length} de ${tianguis.length} tianguis con calle trazada`);
