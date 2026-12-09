// Marchas, concentraciones, rodadas y eventos masivos del día, de la "Agenda de Movilizaciones
// Sociales" que la SSC-CDMX publica cada mañana en PDF. Responde JSON para la app:
//   { fecha: 'YYYY-MM-DD', actualizado, eventos: [{ tipo, hora, lugar, destino, aforo, fecha, lat, lon, aprox }],
//     pedirPdf, faltan: [{ clave, lugar }] }
//
// Desde la nube de Supabase (EE. UU.) no se puede llegar a la SSC ni a los buscadores públicos de
// OpenStreetMap, así que los teléfonos ayudan:
//  - si la copia guardada tiene más de una hora, la respuesta trae `pedirPdf: true` y la app manda el
//    PDF de la SSC por POST (application/pdf). Aquí se lee y se guardan los eventos.
//  - los lugares que aún no tienen coordenadas van en `faltan`: la app los ubica con Photon y los manda
//    por POST (application/json { ubicaciones: { clave: [lat, lon, aprox] } }). Lo ubicado se guarda,
//    así que cada sitio se busca una sola vez.
// Para que nadie reemplace la agenda del día con una falsa, un PDF distinto para la misma fecha solo se
// acepta si llega desde 2 conexiones distintas; y solo se aceptan ubicaciones de lugares que falten.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { extractText, getDocumentProxy } from 'npm:unpdf@3.0.0';
import { armarEventos, enZmvm, EventoCrudo, fechaAgenda, Geo, leerPaginas } from './agenda.ts';

const VIGENCIA_MS = 60 * 60 * 1000;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type',
};

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

function llaves(variable: string): string[] {
  try {
    return Object.values(JSON.parse(Deno.env.get(variable) ?? '{}')) as string[];
  } catch {
    return [];
  }
}

// La app manda su llave publicable en `apikey` (no es JWT): verify_jwt = false y se revisa aquí.
const PERMITIDAS = new Set(
  [...llaves('SUPABASE_PUBLISHABLE_KEYS'), Deno.env.get('SUPABASE_ANON_KEY')].filter(Boolean) as string[],
);
const LLAVE_SERVICIO = llaves('SUPABASE_SECRET_KEYS')[0] ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

/** Fecha de hoy en la Ciudad de México (YYYY-MM-DD; sin horario de verano desde 2022). */
const hoyCdmx = () => new Date(Date.now() - 6 * 3600 * 1000).toISOString().slice(0, 10);
const diaSiguiente = (f: string) => new Date(Date.parse(f) + 86400000).toISOString().slice(0, 10);

async function sha256(x: Uint8Array | string): Promise<string> {
  const datos = typeof x === 'string' ? new TextEncoder().encode(x) : x;
  const h = await crypto.subtle.digest('SHA-256', datos);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const reenviada = (req: Request) => (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
/** IP de quien llama. La pone Cloudflare; x-forwarded-for solo de respaldo, porque se puede inventar. */
const conexionDe = (req: Request) => req.headers.get('cf-connecting-ip')?.trim() || reenviada(req);

interface Fila {
  fecha: string | null;
  crudos: EventoCrudo[] | null;
  geocodigos: Record<string, Geo | null>;
  revisado: string;
  actualizado: string | null;
  pdf_hash: string | null;
  propuesto: { hash: string; ips: string[] } | null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (!PERMITIDAS.has(req.headers.get('apikey') ?? '')) return json({ error: 'apikey inválida' }, 401);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, LLAVE_SERVICIO, { auth: { persistSession: false } });
  const { data } = await db
    .from('movilizaciones')
    .select('fecha, crudos, geocodigos, revisado, actualizado, pdf_hash, propuesto')
    .eq('id', 1)
    .maybeSingle();
  const fila = data as Fila | null;
  const geocodigos = fila?.geocodigos ?? {};

  const respuesta = (f: Pick<Fila, 'fecha' | 'crudos' | 'actualizado' | 'revisado'> | null) => {
    const vieja = !f?.fecha || f.fecha < hoyCdmx() || Date.now() - Date.parse(f.revisado) > VIGENCIA_MS;
    const { eventos, faltan } = armarEventos(f?.crudos ?? [], geocodigos);
    return json({ fecha: f?.fecha ?? '', actualizado: f?.actualizado ?? '', eventos, faltan, pedirPdf: vieja });
  };

  // Depuración: ¿la IP de Cloudflare es la misma que dice x-forwarded-for?
  if (new URL(req.url).searchParams.has('conexion'))
    return json({ cf: req.headers.has('cf-connecting-ip'), coincide: conexionDe(req) === reenviada(req) });
  if (req.method !== 'POST') return respuesta(fila);
  const tipo = req.headers.get('content-type') ?? '';

  // --- Ubicaciones que encontró un teléfono ---
  if (tipo.includes('application/json')) {
    const cuerpo = (await req.json().catch(() => null)) as { ubicaciones?: Record<string, unknown> } | null;
    if (!fila?.crudos || !cuerpo?.ubicaciones) return json({ error: 'nada que ubicar' }, 400);
    const { faltan } = armarEventos(fila.crudos, geocodigos);
    let nuevas = 0;
    for (const { clave } of faltan) {
      const g = cuerpo.ubicaciones[clave];
      if (!Array.isArray(g) || g.length !== 3) continue;
      const [lat, lon, aprox] = g as [unknown, unknown, unknown];
      if (typeof lat !== 'number' || typeof lon !== 'number' || !enZmvm(lat, lon)) continue;
      geocodigos[clave] = [lat, lon, aprox === true];
      nuevas++;
    }
    if (nuevas) {
      // Solo se guardan los últimos 600 lugares para que no crezca sin fin
      const usados = Object.fromEntries(Object.entries(geocodigos).slice(-600));
      await db.from('movilizaciones').update({ geocodigos: usados }).eq('id', 1);
    }
    return respuesta(fila);
  }

  // --- El PDF de la SSC ---
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length < 1000 || bytes.length > 5_000_000 || new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-')
    return json({ error: 'no es un PDF válido' }, 400);
  let paginas: string[];
  try {
    paginas = (await extractText(await getDocumentProxy(bytes), { mergePages: false })).text;
  } catch {
    return json({ error: 'no se pudo leer el PDF' }, 400);
  }
  if (new URL(req.url).searchParams.has('texto')) return json(paginas); // depuración del lector
  if (!/AGENDA DE LA SSC/i.test(paginas[0] ?? '')) return json({ error: 'no parece la agenda de la SSC' }, 400);

  const hash = await sha256(bytes);
  const ahora = new Date().toISOString();
  if (fila && fila.pdf_hash === hash) {
    await db.from('movilizaciones').update({ revisado: ahora }).eq('id', 1);
    return respuesta({ ...fila, revisado: ahora });
  }
  const fecha = fechaAgenda(paginas[0] ?? '');
  const hoy = hoyCdmx();
  // Solo la agenda de hoy (o la de mañana, si la SSC ya la publicó)
  if (!fecha || fecha < hoy || fecha > diaSiguiente(hoy)) return json({ error: `la agenda es del ${fecha}` }, 400);
  if (fila?.fecha && fecha < fila.fecha) return respuesta(fila);

  // Si ya hay agenda publicada para esa fecha, un PDF distinto necesita llegar desde 2 conexiones
  if (fila?.fecha === fecha) {
    const ip = await sha256(conexionDe(req) + hash);
    const ips = fila.propuesto?.hash === hash ? [...new Set([...fila.propuesto.ips, ip])] : [ip];
    if (ips.length < 2) {
      await db.from('movilizaciones').update({ propuesto: { hash, ips } }).eq('id', 1);
      return respuesta(fila);
    }
  }

  const { eventos: crudos } = leerPaginas(paginas);
  if (!crudos.length) return json({ error: 'la agenda no trae eventos' }, 400);
  const nueva = { fecha, crudos, actualizado: ahora, revisado: ahora };
  const { error } = await db
    .from('movilizaciones')
    .upsert({ id: 1, ...nueva, geocodigos, pdf_hash: hash, propuesto: null });
  if (error) return json({ error: error.message }, 500);
  return respuesta(nueva);
});
