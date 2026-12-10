// Verificentros de la CDMX y del Estado de México (zona metropolitana). Ejecutar: npm run verificentros
// Fuente: Directorio de negocios DENUE del INEGI (uso libre citando la fuente); trae coordenadas exactas.
// De él se toman los que sí verifican: no los talleres de "pre verificación", gestores ni unidades federales.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { filasCsv } from './lib/csv.mjs';
import { dist } from './lib/geo.mjs';
import { leerZip } from './lib/zip.mjs';

const CACHE = new URL('../node_modules/.cache/cdmx/', import.meta.url);
mkdirSync(CACHE, { recursive: true });
const ARCHIVOS = ['denue_09_csv', 'denue_15_1_csv', 'denue_15_2_csv'];
const r5 = (x) => Math.round(x * 1e5) / 1e5;
const enZmvm = (lat, lon) => lat > 19.05 && lat < 19.95 && lon > -99.45 && lon < -98.75;
const plano = (s) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const GIROS = ['811199', '811111', '485111', '541620', '931510'];
const ES = /ver[ie]fi?centro|centro de ?veri?fi?cacion/;
// Verificentros de la CDMX que en el DENUE aparecen con el nombre de su empresa
const EMPRESA = /verificacion (vehicular|integral)|servicios de verificacion expres|ecologia ambiental copilco|^nova ambiental|maquinaria kebec|excelencia refaccionaria|verificaciones centenario|mac 4/;
const NO = /pre ?-?\s?verif|federal|servicio (hernandez|reyes)|pandita|unidad de|diagnostico automotores|^oficina|taller|^centros de|andres molina/;

// Están en la lista oficial de la SEDEMA pero no en el DENUE: puestos a mano por su domicilio
const A_MANO = [
  [19.4402, -99.1485, 'Guerrero 55, Guerrero'],
  [19.4208, -99.13697, 'Lucas Alamán 111, Obrera'],
  [19.35572, -99.00731, 'Calzada Ermita Iztapalapa 4054, Santa Martha Acatitla'],
  [19.44543, -99.1917, 'Lago Hielmar 23, Pensil'],
  [19.28295, -99.01027, 'Mar del Néctar, Selene'],
  [19.30393, -99.12352, 'Calzada del Hueso, Ex Hacienda Coapa'],
];
// Del Estado de México, en OpenStreetMap con su número
const DE_OSM = [
  [19.3889, -98.97898, 'NE 911', 'Nezahualcóyotl'],
  [19.40487, -99.27593, 'NA 938', 'Naucalpan'],
  [19.54976, -99.17271, 'TL 971', 'Avenida Alfredo del Mazo, Tlalnepantla'],
  [19.79287, -99.07409, '', 'Zumpango'],
];

const MINUS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'a']);
const ACENTOS = {
  mexico: 'México', lopez: 'López', jose: 'José', juarez: 'Juárez', tlahuac: 'Tláhuac', lazaro: 'Lázaro', cardenas: 'Cárdenas',
  maria: 'María', rio: 'Río', via: 'Vía', kilometro: 'km', peñon: 'Peñón', ramirez: 'Ramírez', angeles: 'Ángeles', seccion: 'Sección',
  aguilas: 'Águilas', aragon: 'Aragón', cuauhtemoc: 'Cuauhtémoc', anahuac: 'Anáhuac', pacifico: 'Pacífico', prolongacion: 'Prolongación',
  adolfo: 'Adolfo', azafran: 'Azafrán', oton: 'Othón', queretaro: 'Querétaro', cuautitlan: 'Cuautitlán', lecheria: 'Lechería',
  revolucion: 'Revolución', purificacion: 'Purificación', heroes: 'Héroes', pantitlan: 'Pantitlán', licenciado: 'Lic.', doctor: 'Dr.',
};
const palabra = (p) => ACENTOS[p] ?? p.charAt(0).toUpperCase() + p.slice(1);
const titulo = (s) =>
  s
    .replace(/^DE (?=SAN)/, '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((p, i) => (i && MINUS.has(p) ? p : palabra(p)))
    .join(' ');

function domicilio(r) {
  let via = r.nom_vial === 'NINGUNO' ? '' : r.nom_vial;
  const dentro = via.match(/\(([^)]+)\)/); // "2 PONIENTE (GABRIEL MANCERA)"
  if (dentro) via = dentro[1];
  else if (r.tipo_vial === 'EJE VIAL') via = via.replace(/^\d\w? (NORTE|SUR|ORIENTE|PONIENTE) (?=\S)/, '');
  const tipo = r.tipo_vial;
  if (via && /^(AVENIDA|CALZADA|CARRETERA|BOULEVARD|CALLEJON|CERRADA|PROLONGACION)$/.test(tipo) && !plano(via).startsWith(plano(tipo)) && !/^(avenida|calzada|carretera|prolongacion|boulevard|via) /.test(plano(via)))
    via = `${tipo} ${via}`;
  via = via.replace(/^CENTRAL LAZARO/, 'EJE CENTRAL LAZARO').replace(/^(?=\d)/, 'CALLE ');
  const num = /^[1-9]/.test(r.numero_ext) ? ` ${/\d$/.test(via) ? '#' : ''}${r.numero_ext}` : '';
  return [via && titulo(via) + num, titulo(r.nomb_asent), titulo(r.municipio)].filter(Boolean).join(', ');
}

function clave(texto, ent) {
  const s = plano(texto).toUpperCase().replace(/GAM/, 'GM').replace(/\bBU(?= ?80)/, 'BJ').replace(/\bC1(?=920)/, 'CI');
  const m = s.match(ent === '09' ? /\b([A-Z]{2})[\s.-]{0,3}(\d{2})\b(?!\d)/ : /\b([A-Z]{2})[\s./-]{0,3}0?(\d{3})\b/);
  return m && !['DE', 'SA', 'CV', 'NO'].includes(m[1]) ? `${m[1]} ${m[2]}` : '';
}

const lista = []; // [lat, lon, clave, domicilio, estado: 0 = CDMX, 1 = Edomex]
const agregar = (f) => {
  const ya = lista.find((x) => dist({ lat: x[0], lon: x[1] }, { lat: f[0], lon: f[1] }) < 150);
  if (!ya) lista.push(f);
  else if (!ya[2] && f[2]) ya[2] = f[2];
};

for (const nombre of ARCHIVOS) {
  const ruta = new URL(`${nombre}.zip`, CACHE);
  if (!existsSync(ruta)) {
    console.log(`Bajando ${nombre}…`);
    const r = await fetch(`https://www.inegi.org.mx/contenidos/masiva/denue/${nombre}.zip`);
    if (!r.ok) throw new Error(`INEGI respondió ${r.status}`);
    writeFileSync(ruta, Buffer.from(await r.arrayBuffer()));
  }
  const { datos } = leerZip(readFileSync(ruta)).find((a) => a.nombre.includes('conjunto_de_datos') && a.nombre.endsWith('.csv'));
  const texto = datos.toString('latin1');
  const fin = texto.indexOf('\n');
  const campos = filasCsv(texto.slice(0, fin))[0].map((x) => x.trim().toLowerCase());
  // Son cientos de miles de negocios: solo se leen los renglones que podrían ser
  const renglones = texto.slice(fin + 1).split(/\r?\n/).filter((l) => /ver[ie]fi|copilco|ambiental|kebec|fenix|centenario|MAC 4/i.test(l));
  for (const l of renglones) {
    const fila = filasCsv(l)[0] ?? [];
    const r = Object.fromEntries(campos.map((c, i) => [c, (fila[i] ?? '').trim()]));
    if (!GIROS.includes(r.codigo_act)) continue;
    const s = plano(`${r.nom_estab} ${r.raz_social}`).replace(/\s+/g, ' ');
    const si = ES.test(s) || (r.cve_ent === '09' && r.codigo_act === '811199' && EMPRESA.test(s));
    if (!si || NO.test(s)) continue;
    const lat = Number(r.latitud);
    const lon = Number(r.longitud);
    if (!enZmvm(lat, lon)) continue;
    agregar([r5(lat), r5(lon), clave(`${r.nom_estab} ${r.raz_social}`, r.cve_ent), domicilio(r), r.cve_ent === '09' ? 0 : 1]);
  }
}
for (const [lat, lon, dom] of A_MANO) agregar([lat, lon, '', dom, 0]);
for (const [lat, lon, cl, dom] of DE_OSM) agregar([lat, lon, cl, dom, 1]);

if (lista.length < 100) throw new Error(`Solo salieron ${lista.length}: revisa si cambió el formato del INEGI`);
lista.sort((a, b) => a[0] - b[0]);
writeFileSync(
  new URL('../src/datos/verificentros.json', import.meta.url),
  `{"fuente":"DENUE, INEGI","lugares":[\n${lista.map((x) => JSON.stringify(x)).join(',\n')}\n]}\n`,
);
console.log(`Verificentros: ${lista.filter((x) => !x[4]).length} en la CDMX y ${lista.filter((x) => x[4]).length} en el Edomex`);
