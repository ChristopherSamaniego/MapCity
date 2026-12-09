// Lector del texto de la "Agenda de Movilizaciones Sociales" de la SSC (sin red ni Deno: se prueba
// también en local con scripts/probar-agenda.ts).

export type Tipo = 'concentracion' | 'rodada' | 'evento';

export interface EventoCrudo {
  tipo: Tipo;
  hora: string | null; // 'HH:MM' o null = durante el día
  lugarCrudo: string;
  destino: string | null;
  aforo: number | null;
  fecha: string | null; // texto "Del … al …" si dura varios días
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const limpio = (s: string) => s.replace(/\s+/g, ' ').trim();
export const sinAcentos = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

// Etiquetas que cierran un campo
const ETIQUETAS = /(?:Lugar(?: \d)?:|Destino:|Demanda:|Fecha:|Aforo:|Organizaciones en apoyo:|Hora:)/;

function campo(bloque: string, etiqueta: string): string | null {
  const m = bloque.match(new RegExp(`${etiqueta}\\s*([\\s\\S]*?)(?=${ETIQUETAS.source}|$)`));
  return m ? m[1] : null;
}

/** Fecha de la agenda ("08 de Diciembre 2026") como YYYY-MM-DD. */
export function fechaAgenda(texto: string): string | null {
  const m = sinAcentos(texto).match(/(\d{1,2}) de ([a-z]+)(?: de)? (\d{4})/);
  const mes = m ? MESES.indexOf(m[2]) : -1;
  if (!m || mes < 0) return null;
  return `${m[3]}-${String(mes + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/** Eventos de una página. `esparcimiento` = páginas de conciertos, deportes, etc. */
export function eventosDePagina(texto: string, esparcimiento: boolean): EventoCrudo[] {
  const partes = texto.split(/Hora:/).slice(1);
  return partes.flatMap((p) => {
    const bloque = 'Hora:' + p;
    const hora = bloque.match(/^Hora:\s*(\d{1,2}):(\d{2})/);
    const aforo = bloque.match(/Aforo:\s*([\d,.]+)/);
    const destino = campo(bloque, 'Destino:');
    const fecha = bloque.match(/Fecha:\s*(Del [\s\S]*?\d{4}(?:\s+al\s+[\s\S]*?\d{4})?)/i);
    // Puede haber "Lugar 1:", "Lugar 2:"… (jornadas itinerantes): cada uno cuenta como un punto
    const lugares = [...bloque.matchAll(/Lugar(?: \d)?:/g)].map((m) =>
      campo(bloque.slice(m.index!), 'Lugar(?: \\d)?:'),
    );
    return lugares
      .filter((l): l is string => !!l && limpio(l).length > 2)
      .map((l) => ({
        tipo: (destino ? 'rodada' : esparcimiento ? 'evento' : 'concentracion') as Tipo,
        hora: hora ? `${hora[1].padStart(2, '0')}:${hora[2]}` : null,
        lugarCrudo: l,
        destino: destino ? limpio(destino) : null,
        aforo: aforo ? Number(aforo[1].replace(/[,.]/g, '')) || null : null,
        fecha: fecha ? limpio(fecha[1]) : null,
      }));
  });
}

/** Todos los eventos de la agenda (una entrada por página del PDF). */
export function leerPaginas(paginas: string[]): { fecha: string | null; eventos: EventoCrudo[] } {
  return {
    fecha: fechaAgenda(paginas[0] ?? ''),
    eventos: paginas.flatMap((t) => eventosDePagina(t, /ESPARCIMIENTO/i.test(t))),
  };
}

const PALABRAS_VACIAS = new Set(['de', 'la', 'el', 'los', 'las', 'del', 'y', 'a', 'en', 'no', 'col', 'alc', 'av']);
// Nota: "ciudad" y "méxico" sí cuentan: distinguen "Arena México" de "Arena Ciudad de México".
const tokens = (s: string) =>
  sinAcentos(s)
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(' ')
    .filter((t) => t.length > 1 && !PALABRAS_VACIAS.has(t));

/** Palabras en común entre los dos nombres sobre las palabras de ambos (1 = mismas palabras). */
export function similitud(a: string, b: string) {
  const x = new Set(tokens(a));
  const y = new Set(tokens(b));
  const comunes = [...x].filter((t) => y.has(t)).length;
  return comunes / (x.size + y.size - comunes || 1);
}

/**
 * ¿El nombre que regresó el buscador se parece al sitio buscado? La mitad de sus palabras deben estar
 * en lo buscado y, si ambos tienen 2 o más palabras, al menos 2 deben coincidir (así "Edificio de
 * Gobierno" no se confunde con una "Calle Gobierno").
 */
export function parecido(buscado: string, encontrado: string) {
  const a = new Set(tokens(buscado));
  const b = [...new Set(tokens(encontrado))];
  if (!b.length || !a.size) return false;
  const iguales = b.filter((t) => a.has(t)).length;
  return iguales / b.length >= 0.5 && iguales >= Math.min(2, a.size, b.length);
}

// ---------- Ubicar cada lugar en el mapa ----------
// Lo hace el teléfono (con Photon, como la búsqueda de destinos): los buscadores públicos de
// OpenStreetMap no aceptan consultas desde la nube de Supabase. Lo ubicado se guarda en el servidor.

export type Geo = [number, number, boolean]; // lat, lon, aproximado
export interface Resultado {
  lat: number;
  lon: number;
  nombre: string;
  numero: boolean; // el resultado es un edificio con número (no una calle o colonia)
}
export type Buscar = (q: string) => Promise<Resultado[]>;

export const enZmvm = (lat: number, lon: number) => lat > 19.05 && lat < 19.95 && lon > -99.45 && lon < -98.75;
export const claveLugar = (lugarCrudo: string) => limpio(lugarCrudo).toLowerCase();

// Centro aproximado y radio (km) de cada alcaldía: para descartar homónimos en otra parte de la ciudad
const ALCALDIAS: Record<string, [number, number, number]> = {
  'alvaro obregon': [19.358, -99.226, 8],
  azcapotzalco: [19.484, -99.184, 5],
  'benito juarez': [19.38, -99.16, 4],
  coyoacan: [19.33, -99.15, 6],
  'cuajimalpa de morelos': [19.357, -99.3, 8],
  cuajimalpa: [19.357, -99.3, 8],
  cuauhtemoc: [19.433, -99.15, 4],
  'gustavo a. madero': [19.49, -99.11, 8],
  iztacalco: [19.395, -99.097, 4],
  iztapalapa: [19.355, -99.06, 9],
  'la magdalena contreras': [19.3, -99.24, 7],
  'magdalena contreras': [19.3, -99.24, 7],
  'miguel hidalgo': [19.42, -99.2, 6],
  'milpa alta': [19.19, -99.02, 10],
  tlahuac: [19.285, -99.0, 7],
  tlalpan: [19.23, -99.18, 14],
  'venustiano carranza': [19.43, -99.1, 5],
  xochimilco: [19.25, -99.1, 9],
};
const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot(a.lat - b.lat, (a.lon - b.lon) * 0.94) * 111.2;

/**
 * Ubica un lugar: primero el sitio por su nombre, luego la dirección y al final la colonia (aprox.).
 * Para no confundir sitios con el mismo nombre ("CFE Zona Coapa" con otra oficina de la CFE), cada
 * resultado debe quedar a menos de 2.5 km de la colonia que dice la agenda o, si no la dice, dentro de
 * la alcaldía.
 */
export async function ubicar(lugarCrudo: string, buscar: Buscar): Promise<Geo | null> {
  const lineas = lugarCrudo
    .split('\n')
    .map(limpio)
    .filter(Boolean);
  const texto = limpio(lugarCrudo);
  const sitio = (lineas[0] ?? texto).replace(/,$/, '');
  const col = texto.match(/Col\.\s*([^,]+)/)?.[1]?.trim();
  const alc = texto.match(/Alc\.\s*([^,]+)/)?.[1]?.trim();
  const ciudad = alc ? `${alc}, Ciudad de México` : 'Ciudad de México';
  const enCol = (q: string) => `${q}, ${col ? col + ', ' : ''}${ciudad}`;
  const zona = alc ? ALCALDIAS[sinAcentos(alc)] : undefined;
  const enAlcaldia = (r: { lat: number; lon: number }) => !zona || km(r, { lat: zona[0], lon: zona[1] }) <= zona[2];

  // La colonia sirve de referencia (y de respuesta aproximada si no se encuentra nada más preciso)
  const ref = col ? (await buscar(`${col}, ${ciudad}`)).find(enAlcaldia) : undefined;
  const cerca = (r: { lat: number; lon: number }) => (ref ? km(r, ref) <= 2.5 : enAlcaldia(r));

  // 1) El sitio por su nombre (Zócalo, Cámara de Diputados, Estadio GNP Seguros…). Se queda el más
  //    parecido ("Arena México" y no "Arena Ciudad de México"). Un nombre idéntico dentro de la alcaldía
  //    se acepta aunque la colonia de referencia haya salido mal (hay muchas colonias "Centro").
  //    Si el nombre completo no aparece, se prueba cada parte ("Alameda Central" de "Av. Juárez,
  //    Alameda Central y Diagonal…").
  const partes = sitio
    .split(/,| y /)
    .map(limpio)
    .filter((p) => tokens(p).length >= 2 && !/^(av|avenida|calle|calz|calzada|eje|prol)\b/.test(sinAcentos(p)));
  for (const nombre of [...new Set([sitio, ...partes])].slice(0, 3)) {
    const mejor = (await buscar(`${nombre}, ${ciudad}`))
      .filter((r) => parecido(nombre, r.nombre) && enAlcaldia(r))
      .map((r) => ({ r, s: similitud(nombre, r.nombre) }))
      .sort((a, b) => b.s - a.s)[0];
    if (mejor && (cerca(mejor.r) || mejor.s >= 0.99)) return [mejor.r.lat, mejor.r.lon, false];
  }
  // Sin colonia ni alcaldía no hay con qué revisar una dirección: mejor no ubicarlo
  if (!col && !alc) return null;

  // 2) La dirección: calle y número, o el cruce de dos calles
  const direccion = lineas.slice(1).join(', ') || texto;
  const calle = direccion
    .split(/,\s*Col\./)[0]
    .replace(/No\.\s*/g, '')
    .replace(/ s\/n/i, '');
  const cruce = calle.match(/^(.+?)\s+y\s+(.+)$/);
  if (cruce) {
    // Los buscadores no entienden cruces: cada calle en la colonia y el punto medio si están cerca
    const a = (await buscar(enCol(cruce[1]))).filter(cerca);
    const b = (await buscar(enCol(cruce[2]))).filter(cerca);
    for (const x of a.slice(0, 3))
      for (const y of b.slice(0, 3)) if (km(x, y) < 0.6) return [(x.lat + y.lat) / 2, (x.lon + y.lon) / 2, true];
  } else if (/\d/.test(calle)) {
    const r = (await buscar(enCol(calle))).find((x) => x.numero && cerca(x));
    if (r) return [r.lat, r.lon, false];
  }

  // 3) La colonia (aproximado)
  return ref ? [ref.lat, ref.lon, true] : null;
}

export interface Evento {
  tipo: Tipo;
  hora: string | null;
  lugar: string;
  destino: string | null;
  aforo: number | null;
  fecha: string | null;
  lat: number;
  lon: number;
  aprox: boolean;
}

/** Eventos ya ubicados y los lugares que faltan por ubicar. */
export function armarEventos(crudos: EventoCrudo[], geocodigos: Record<string, Geo | null>) {
  const eventos: Evento[] = [];
  const faltan: { clave: string; lugar: string }[] = [];
  for (const e of crudos) {
    const clave = claveLugar(e.lugarCrudo);
    const g = geocodigos[clave];
    if (!g) {
      if (!faltan.some((f) => f.clave === clave)) faltan.push({ clave, lugar: e.lugarCrudo });
      continue;
    }
    const { lugarCrudo, ...resto } = e;
    eventos.push({
      ...resto,
      lugar: limpio(lugarCrudo).replace(/,?\s*Alc\.\s*[^,]+$/, ''),
      lat: Math.round(g[0] * 1e5) / 1e5,
      lon: Math.round(g[1] * 1e5) / 1e5,
      aprox: g[2],
    });
  }
  return { eventos, faltan };
}
