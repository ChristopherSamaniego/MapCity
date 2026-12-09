// Precios del día de las gasolineras de la ZMVM, de la lista pública que la CRE (hoy CNE) publica
// con lo que reporta cada permisionario. Responde JSON para la app:
//   { actualizado, estaciones: [[permiso, lat, lon, nombre, regular, premium, diesel], ...] }
// (0 = no reporta ese combustible). La app une por número de permiso con su copia, que ya trae
// marca y dirección.
//
// Las dos listas pesan ~6 MB: se bajan como mucho cada 3 horas y el resultado se guarda en la
// tabla `precios_gasolina`. Si la CRE no responde, se devuelve lo último que se guardó.

import { createClient } from 'npm:@supabase/supabase-js@2';

const LUGARES = 'https://publicacionexterna.azurewebsites.net/publicaciones/places';
const PRECIOS = 'https://publicacionexterna.azurewebsites.net/publicaciones/prices';
const VIGENCIA_MS = 3 * 60 * 60 * 1000;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type',
};

type Estacion = [string, number, number, string, number, number, number];
interface Datos {
  actualizado: string;
  estaciones: Estacion[];
  error?: string;
}

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=1800' },
  });

async function bajar(url: string): Promise<string> {
  const r = await fetch(url, { headers: { 'User-Agent': 'MapCity/0.1 (precios de gasolina)' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return await r.text();
}

const enZmvm = (lat: number, lon: number) => lat > 19.05 && lat < 19.95 && lon > -99.45 && lon < -98.75;
const r5 = (x: number) => Math.round(x * 1e5) / 1e5;

async function revisar(): Promise<Datos> {
  const [lugares, precios] = await Promise.all([bajar(LUGARES), bajar(PRECIOS)]);
  const est = new Map<string, { permiso: string; lat: number; lon: number; nombre: string; p: number[] }>();
  for (const m of lugares.matchAll(/<place place_id="(\d+)">([\s\S]*?)<\/place>/g)) {
    const lon = Number(m[2].match(/<x>([-\d.]+)<\/x>/)?.[1]);
    const lat = Number(m[2].match(/<y>([-\d.]+)<\/y>/)?.[1]);
    if (!enZmvm(lat, lon)) continue;
    const nombre = (m[2].match(/<name>([^<]*)<\/name>/)?.[1] ?? '').replace(/&amp;/g, '&').trim();
    const permiso = (m[2].match(/<cre_id>([^<]*)<\/cre_id>/)?.[1] ?? '').trim();
    if (permiso) est.set(m[1], { permiso, lat, lon, nombre, p: [0, 0, 0] });
  }
  const TIPOS = ['regular', 'premium', 'diesel'];
  for (const m of precios.matchAll(/<place place_id="(\d+)">([\s\S]*?)<\/place>/g)) {
    const e = est.get(m[1]);
    if (!e) continue;
    for (const g of m[2].matchAll(/<gas_price type="(\w+)">([\d.]+)</g)) {
      const k = TIPOS.indexOf(g[1]);
      if (k >= 0) e.p[k] = Number(g[2]);
    }
  }
  const estaciones = [...est.values()]
    .filter((e) => e.p.some(Boolean))
    .map((e): Estacion => [e.permiso, r5(e.lat), r5(e.lon), e.nombre.slice(0, 60), e.p[0], e.p[1], e.p[2]]);
  if (estaciones.length < 300) throw new Error(`la lista de la CRE vino incompleta (${estaciones.length})`);
  return { actualizado: new Date().toISOString(), estaciones };
}

/** Llaves con nombre (`{"default":"sb_..."}`) que Supabase pone en el entorno de la función. */
function llaves(variable: string): string[] {
  try {
    return Object.values(JSON.parse(Deno.env.get(variable) ?? '{}')) as string[];
  } catch {
    return [];
  }
}

// La app manda su llave publicable (sb_publishable_…) en `apikey`: no es un JWT, así que la función
// se despliega con verify_jwt = false y la llave se revisa aquí.
const PERMITIDAS = new Set(
  [...llaves('SUPABASE_PUBLISHABLE_KEYS'), Deno.env.get('SUPABASE_ANON_KEY')].filter(Boolean) as string[],
);
const LLAVE_SERVICIO = llaves('SUPABASE_SECRET_KEYS')[0] ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (!PERMITIDAS.has(req.headers.get('apikey') ?? '')) return json({ error: 'apikey inválida' }, 401);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, LLAVE_SERVICIO, { auth: { persistSession: false } });
  const { data: fila } = await db.from('precios_gasolina').select('datos, revisado').eq('id', 1).maybeSingle();
  let datos = (fila?.datos ?? null) as Datos | null;
  if (!fila || Date.now() - Date.parse(fila.revisado) > VIGENCIA_MS) {
    try {
      datos = await revisar();
      await db.from('precios_gasolina').upsert({ id: 1, datos, revisado: new Date().toISOString() });
    } catch (e) {
      if (!datos) return json({ error: `No se pudo consultar la CRE: ${e}` }, 502);
      // Para no reintentar en cada llamada mientras la CRE esté caída
      await db.from('precios_gasolina').update({ revisado: new Date().toISOString() }).eq('id', 1);
      datos = { ...datos, error: 'No se pudo consultar la CRE; son los últimos precios conocidos' };
    }
  }
  return json(datos);
});
