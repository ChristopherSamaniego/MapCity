// Datos públicos extra para el conductor. Ejecutar: npm run extras
// Cada fuente es independiente: si una falla, las demás se guardan igual.
//
//  tianguis.json         Tianguis de la CDMX: ubicación, días y horario (Datos Abiertos CDMX)
//  encharcamientos.json  Sitios recurrentes de encharcamiento (Datos Abiertos CDMX)
//  estacionamientos.json Estacionamientos públicos (Datos Abiertos CDMX)
//  parquimetros.json     Parquímetros (Datos Abiertos CDMX)
//  escuelas.json         Escuelas públicas y privadas → zonas escolares (Datos Abiertos CDMX)
//  gasolineras.json      Gasolineras de la ZMVM con precios (Comisión Reguladora de Energía)
//  topes.json            Topes y reductores de velocidad (OpenStreetMap)

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { objetosCsv } from './lib/csv.mjs';
import { Indice, dist } from './lib/geo.mjs';
import { overpass, ZMVM } from './lib/overpass.mjs';
import { leerDbf, leerShp, utmALatLon } from './lib/shp.mjs';
import { repararTexto } from './lib/texto.mjs';
import { leerZip } from './lib/zip.mjs';

const CACHE = new URL('../node_modules/.cache/cdmx/', import.meta.url);
mkdirSync(CACHE, { recursive: true });
const r5 = (x) => Math.round(x * 1e5) / 1e5;
const enZmvm = (lat, lon) => lat > 19.05 && lat < 19.95 && lon > -99.45 && lon < -98.75;

// Marcas de gasolinera con su nombre de siempre (OSM las trae escritas de varias formas)
const MARCAS = [
  ['Pemex', /\bpemex\b/],
  ['G500', /\bg\s?500\b/],
  ['BP', /\bbp\b/],
  ['Shell', /\bshell\b/],
  ['TotalEnergies', /\btotal(energies)?\b/],
  ['Repsol', /\brepsol\b/],
  ['Hidrosina', /\bhidrosina\b/],
  ['Oxxo Gas', /\boxxo\b/],
  ['Mobil', /\bmobil\b/],
  ['Gulf', /\bgulf\b/],
  ['Red Energy', /\bred energy\b/],
  ['7-Eleven', /\b7[\s-]?eleven\b/],
  ['Valero', /\bvalero\b/],
  ['Arco', /\barco\b/],
  ['Chevron', /\bchevron\b/],
  ['Petro Seven', /\bpetro\s?seven\b/],
  ['Orsan', /\borsan\b/],
  ['La Gas', /\bla gas\b/],
  ['Rendichicas', /\brendichicas\b/],
];
/** Distancia en metros de un punto [lat, lon] a una línea. */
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

/** La primera marca conocida que aparezca en los textos (marca de OSM primero). */
function marcaGasolinera(...textos) {
  for (const t of textos) {
    const s = (t ?? '').toLowerCase();
    for (const [marca, re] of MARCAS) if (re.test(s)) return marca;
  }
  return '';
}
const guardar = (archivo, datos) =>
  writeFileSync(
    new URL(`../src/datos/${archivo}`, import.meta.url),
    JSON.stringify({ actualizado: new Date().toISOString(), ...datos }),
  );

async function bajar(url, nombre, { binario = false, fresco = false } = {}) {
  const archivo = new URL(nombre, CACHE);
  if (!fresco && existsSync(archivo)) return binario ? readFileSync(archivo) : readFileSync(archivo, 'utf8');
  const r = await fetch(url, { headers: { 'User-Agent': 'MapCity/0.1' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  writeFileSync(archivo, buf);
  return binario ? buf : buf.toString('utf8');
}

/** Shapefile dentro de un zip → [{ partes: [[lat, lon]...][], attrs }] en WGS84. */
function shapefileDeZip(zip) {
  const arch = leerZip(zip).filter((a) => !a.nombre.includes('__MACOSX'));
  const de = (ext) => arch.find((a) => a.nombre.toLowerCase().endsWith(ext))?.datos;
  const geoms = leerShp(de('.shp'));
  const attrs = leerDbf(de('.dbf'), 'utf8');
  const prj = de('.prj')?.toString() ?? '';
  const zona = Number(prj.match(/UTM_Zone_(\d+)/i)?.[1] ?? 14);
  const utm = /PROJCS/i.test(prj);
  return geoms.map((partes, i) => ({
    partes: partes.map((pts) => pts.map(([x, y]) => (utm ? utmALatLon(x, y, zona) : [y, x]))),
    attrs: attrs[i] ?? {},
  }));
}

const fuentes = {
  async tianguis() {
    const j = JSON.parse(
      await bajar(
        'https://datos.cdmx.gob.mx/dataset/64aa33ed-e3f4-4949-aab5-4fcca129eecd/resource/c9360f3f-ce49-4b4f-a3c9-f221a97f870e/download/c9360f3f-ce49-4b4f-a3c9-f221a97f870e.json',
        'tianguis.json',
      ),
    );
    const DIAS = ['DOMINGO', 'LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO'];
    const sinAcento = (s) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
    const res = [];
    for (const f of j.features) {
      const [lon, lat] = f.geometry?.coordinates ?? [];
      if (!enZmvm(lat, lon)) continue;
      const p = f.properties;
      const dias = sinAcento(p['DÍA'] ?? p.DIA);
      let mascara = 0;
      DIAS.forEach((d, i) => dias.includes(d) && (mascara |= 1 << i));
      const h = (p.HORARIO ?? '').match(/(\d{1,2}):?(\d{2})?\s*A\s*(\d{1,2}):?(\d{2})?/i);
      const ini = h ? Number(h[1]) : 7;
      const fin = h ? Number(h[3]) : 18;
      if (!mascara) continue;
      res.push([r5(lat), r5(lon), mascara, ini, fin, repararTexto(p.UBIC_ ?? p.NOMBRE_COL ?? '').trim()]);
    }
    guardar('tianguis.json', { tianguis: res });
    return `${res.length} tianguis`;
  },

  async encharcamientos() {
    const zip = await bajar(
      'https://datos.cdmx.gob.mx/dataset/75b84746-d9fe-4343-a733-d3e1da77344a/resource/eadeb623-52e9-4594-82ae-30ba70c7dfe7/download/eadeb623-52e9-4594-82ae-30ba70c7dfe7.zip',
      'encharcamientos.zip',
      { binario: true },
    );
    // Cada polígono se guarda como centro + radio (suficiente para avisar al pasar cerca)
    const res = [];
    for (const { partes } of shapefileDeZip(zip)) {
      const pts = partes.flat();
      if (!pts.length) continue;
      const c = {
        lat: pts.reduce((s, p) => s + p[0], 0) / pts.length,
        lon: pts.reduce((s, p) => s + p[1], 0) / pts.length,
      };
      const radio = Math.max(...pts.map(([lat, lon]) => dist(c, { lat, lon })));
      if (!enZmvm(c.lat, c.lon)) continue;
      res.push([r5(c.lat), r5(c.lon), Math.min(400, Math.round(radio))]);
    }
    guardar('encharcamientos.json', { sitios: res });
    return `${res.length} sitios de encharcamiento`;
  },

  async estacionamientos() {
    const zip = await bajar(
      'https://datos.cdmx.gob.mx/dataset/c8a7c4a8-6e0e-4218-87e9-6336fb70b48d/resource/c5e5064a-8c2e-4688-bd12-b8a1905579ea/download/c5e5064a-8c2e-4688-bd12-b8a1905579ea.zip',
      'estacionamientos.zip',
      { binario: true },
    );
    const res = [];
    for (const { partes, attrs } of shapefileDeZip(zip)) {
      const p = partes[0]?.[0];
      if (!p || !enZmvm(p[0], p[1])) continue;
      // Registros del DENUE (INEGI): nombre comercial + calle y número
      const generico = !attrs.NOM_ESTAB || /^ESTACIONAMIENTO( PUBLICO)?( SIN NOMBRE)?$/i.test(attrs.NOM_ESTAB);
      const nombre = generico ? 'Estacionamiento público' : attrs.NOM_ESTAB;
      const calle = [attrs.NOM_VIAL, attrs.NUMERO_EXT].filter((x) => x && x !== '0').join(' ');
      res.push([r5(p[0]), r5(p[1]), nombre.slice(0, 50), calle.slice(0, 50)]);
    }
    guardar('estacionamientos.json', { lugares: res });
    return `${res.length} estacionamientos`;
  },

  async parquimetros() {
    const j = JSON.parse(
      await bajar(
        'https://datos.cdmx.gob.mx/dataset/506d70c0-abc1-4207-88da-3fd5a28df30b/resource/61d4e855-365c-4cdf-b251-67d6c5a2cd20/download/61d4e855-365c-4cdf-b251-67d6c5a2cd20.json',
        'parquimetros.json',
      ),
    );
    const res = j.features
      .map((f) => f.geometry?.coordinates)
      .filter((c) => c && enZmvm(c[1], c[0]))
      .map(([lon, lat]) => [r5(lat), r5(lon)]);
    guardar('parquimetros.json', { puntos: res });
    return `${res.length} parquímetros`;
  },

  async escuelas() {
    const fuentesCsv = [
      'https://datos.cdmx.gob.mx/dataset/f4be0114-49fd-4a4a-84ab-3d12b54d9435/resource/2aace691-0dc3-4e80-9564-92d56a9e9022/download/2aace691-0dc3-4e80-9564-92d56a9e9022.csv',
      'https://datos.cdmx.gob.mx/dataset/6ab735f4-a764-449b-8e1e-f527f7fd304d/resource/72f904fb-3d44-48f4-a376-6aa635d06acc/download/72f904fb-3d44-48f4-a376-6aa635d06acc.csv',
    ];
    // Varias escuelas en el mismo predio cuentan como una zona escolar
    const ind = new Indice();
    const res = [];
    for (const [i, url] of fuentesCsv.entries()) {
      for (const f of objetosCsv(await bajar(url, `escuelas-${i}.csv`))) {
        const p = { lat: Number(f.latitud), lon: Number(f.longitud) };
        if (!enZmvm(p.lat, p.lon) || ind.cerca(p, 40).length) continue;
        ind.agregar(p);
        res.push([r5(p.lat), r5(p.lon)]);
      }
    }
    guardar('escuelas.json', { escuelas: res });
    return `${res.length} zonas escolares`;
  },

  async gasolineras() {
    // Precios del día: siempre se vuelven a bajar
    const lugares = await bajar('https://publicacionexterna.azurewebsites.net/publicaciones/places', 'cre-places.xml', {
      fresco: true,
    });
    const precios = await bajar('https://publicacionexterna.azurewebsites.net/publicaciones/prices', 'cre-prices.xml', {
      fresco: true,
    });
    const est = new Map();
    for (const m of lugares.matchAll(/<place place_id="(\d+)">([\s\S]*?)<\/place>/g)) {
      const x = Number(m[2].match(/<x>([-\d.]+)<\/x>/)?.[1]);
      const y = Number(m[2].match(/<y>([-\d.]+)<\/y>/)?.[1]);
      if (!enZmvm(y, x)) continue;
      const nombre = (m[2].match(/<name>([\s\S]*?)<\/name>/)?.[1] ?? '').replace(/&amp;/g, '&').trim();
      const permiso = (m[2].match(/<cre_id>([^<]*)<\/cre_id>/)?.[1] ?? '').trim();
      est.set(m[1], { lat: y, lon: x, nombre, permiso });
    }
    // Una estación puede venir en varios <place> (uno por combustible): se juntan
    const TIPOS = ['regular', 'premium', 'diesel'];
    for (const m of precios.matchAll(/<place place_id="(\d+)">([\s\S]*?)<\/place>/g)) {
      const e = est.get(m[1]);
      if (!e) continue;
      e.precios ??= [0, 0, 0];
      for (const g of m[2].matchAll(/<gas_price type="(\w+)">([\d.]+)</g)) {
        const k = TIPOS.indexOf(g[1]);
        if (k >= 0) e.precios[k] = Number(g[2]);
      }
    }
    // Marca, dirección y horario: de OpenStreetMap (la CRE no los publica). Se une por cercanía.
    // Si Overpass no responde, se usa la última copia bajada (las marcas casi no cambian)
    const copiaOsm = new URL('osm-fuel.json', CACHE);
    let elementos;
    try {
      elementos = (await overpass(`[out:json][timeout:180];nwr["amenity"="fuel"](${ZMVM});out center tags qt;`))
        .elements;
      writeFileSync(copiaOsm, JSON.stringify(elementos));
    } catch (e) {
      if (!existsSync(copiaOsm)) throw e;
      console.log('  gasolineras: Overpass no respondió, uso la copia anterior de OpenStreetMap');
      elementos = JSON.parse(readFileSync(copiaOsm, 'utf8'));
    }
    const osm = elementos
      .map((e) => ({ lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon, t: e.tags ?? {} }))
      .filter((e) => typeof e.lat === 'number');
    const cercaOsm = (e) => {
      let mejor = null;
      for (const o of osm) {
        const d = dist(e, o);
        if (d < 80 && (!mejor || d < mejor.d)) mejor = { o, d };
      }
      return mejor?.o.t ?? {};
    };
    let conMarca = 0;
    let conCalle = 0;
    const res = [...est.values()]
      .filter((e) => e.precios?.some(Boolean))
      .map((e) => {
        const t = cercaOsm(e);
        // La razón social solo cuenta para cadenas que la usan como marca ("ARCO NORTE SA" no es Arco)
        const marca =
          marcaGasolinera(t.brand, t.name, t.operator) ||
          (/hidrosina|oxxo|petro ?seven|orsan|g ?500/i.test(e.nombre) ? marcaGasolinera(e.nombre) : '');
        const calle = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ');
        const horario = !t.opening_hours ? '' : t.opening_hours === '24/7' ? '24 h' : t.opening_hours.slice(0, 40);
        if (marca) conMarca++;
        if (calle) conCalle++;
        return [
          r5(e.lat),
          r5(e.lon),
          e.nombre.slice(0, 60),
          ...e.precios,
          marca,
          calle.slice(0, 60),
          e.permiso,
          horario,
        ];
      });
    // Sin dirección en OSM: el nombre de la calle más cercana (casi siempre la de enfrente)
    const sinCalle = res.filter((r) => !r[7]);
    for (let i = 0; i * 50 < sinCalle.length; i++) {
      const lote = sinCalle.slice(i * 50, (i + 1) * 50);
      const huella = createHash('sha1')
        .update(JSON.stringify(lote.map((r) => [r[0], r[1]])))
        .digest('hex')
        .slice(0, 12);
      const archivo = new URL(`gas-calles-${huella}.json`, CACHE);
      let calles;
      try {
        calles = existsSync(archivo)
          ? JSON.parse(readFileSync(archivo, 'utf8'))
          : (
              await overpass(
                `[out:json][timeout:180];(${lote
                  .map(
                    ([la, lo]) =>
                      `way(around:60,${la},${lo})[highway~"^(trunk|primary|secondary|tertiary|unclassified|residential|motorway_link|trunk_link|primary_link|secondary_link)$"][name];`,
                  )
                  .join('')});out geom qt;`,
              )
            ).elements.map((e) => ({ nombre: e.tags.name, puntos: e.geometry.map((g) => [g.lat, g.lon]) }));
        writeFileSync(archivo, JSON.stringify(calles));
      } catch (e) {
        console.log(`  gasolineras: calles cercanas, lote ${i}: ${e.message}`);
        continue;
      }
      for (const r of lote) {
        let mejor = null;
        for (const c of calles) {
          const d = distALinea([r[0], r[1]], c.puntos);
          if (d < 60 && (!mejor || d < mejor.d)) mejor = { d, nombre: c.nombre };
        }
        if (mejor) {
          r[7] = `cerca de ${mejor.nombre}`.slice(0, 60);
          conCalle++;
        }
      }
    }
    guardar('gasolineras.json', { fuente: 'CRE + OpenStreetMap', estaciones: res });
    console.log(`  gasolineras: ${conMarca} con marca, ${conCalle} con calle (OpenStreetMap)`);
    const regs = res
      .map((r) => r[3])
      .filter(Boolean)
      .sort((a, b) => a - b);
    return `${res.length} gasolineras (regular: mín $${regs[0]}, mediana $${regs[Math.floor(regs.length / 2)]})`;
  },

  async topes() {
    const datos = await overpass(
      `[out:json][timeout:180];node["traffic_calming"~"^(bump|hump|table|cushion|yes|rumble_strip|dip)$"](${ZMVM});out qt;`,
    );
    const res = datos.elements.filter((e) => typeof e.lat === 'number').map((e) => [r5(e.lat), r5(e.lon)]);
    guardar('topes.json', { topes: res });
    return `${res.length} topes`;
  },
};

const solo = process.argv.slice(2);
for (const [nombre, f] of Object.entries(fuentes)) {
  if (solo.length && !solo.includes(nombre)) continue;
  try {
    console.log(`✔ ${nombre}: ${await f()}`);
  } catch (e) {
    console.log(`✘ ${nombre}: ${e.message}`);
  }
}
