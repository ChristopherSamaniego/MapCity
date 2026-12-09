// Estado de la contingencia ambiental en la ZMVM, leído de los boletines oficiales de la CAMe que
// publica aire.cdmx.gob.mx (no existe una API oficial). Responde JSON para la app:
//   { activa, fase, contaminante, titulo, boletin: { numero, fecha, hora, url },
//     restricciones: { "AAAA-MM-DD": { reglas: { "2": [0..9], "1": [...], "0": [...], "00": [...] }, engomado, horario } } }
//
// Para no consultar el sitio en cada llamada, el estado se guarda en la tabla `contingencia` y se
// revisa la portada como mucho cada 4 minutos. Solo se baja el PDF cuando aparece un boletín nuevo.
// Una tarea programada la llama cada 5 minutos (migración contingencia_al_momento): así los teléfonos
// reciben la respuesta ya lista. `revisado` dice cuándo se confirmó.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { extractText, getDocumentProxy } from 'npm:unpdf@3.0.0';
import { aplicarBoletin, EstadoContingencia, hoyCdmx, leerPortada, parsearBoletin, sinContingencia } from './parser.ts';

const PORTADA = 'https://www.aire.cdmx.gob.mx/default.php';
const VIGENCIA_MS = 4 * 60 * 1000;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type',
};

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

async function bajar(url: string): Promise<Response> {
  const r = await fetch(url, {
    headers: { 'User-Agent': 'MapCity/0.1 (consulta de contingencia ambiental)' },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r;
}

async function revisar(prev: EstadoContingencia | null): Promise<EstadoContingencia> {
  const html = await (await bajar(PORTADA)).text();
  // Una página de mantenimiento no es lo mismo que "no hay contingencia"
  if (!/slideshow/i.test(html)) throw new Error('portada inesperada');
  const portada = leerPortada(html);
  const hoy = hoyCdmx();
  if (!portada) return sinContingencia(prev);
  // Mismo boletín que ya se leyó: solo se quitan restricciones de días pasados
  if (prev?.boletin?.numero === portada.numero) {
    const restricciones = Object.fromEntries(Object.entries(prev.restricciones).filter(([f]) => f >= hoy));
    return { ...prev, restricciones, error: undefined };
  }
  const pdf = await getDocumentProxy(new Uint8Array(await (await bajar(portada.url)).arrayBuffer()));
  const { text } = await extractText(pdf, { mergePages: true });
  return aplicarBoletin(prev, parsearBoletin(text as string, portada.url, portada.numero), hoy);
}

/** Llaves con nombre (`{"default":"sb_..."}`) que Supabase pone en el entorno de la función. */
function llaves(variable: string): string[] {
  try {
    return Object.values(JSON.parse(Deno.env.get(variable) ?? '{}')) as string[];
  } catch {
    return [];
  }
}

// La app manda su llave publicable (sb_publishable_…) en el encabezado `apikey`. No es un JWT, así
// que la función se despliega con verify_jwt = false y la llave se revisa aquí.
const PERMITIDAS = new Set(
  [...llaves('SUPABASE_PUBLISHABLE_KEYS'), Deno.env.get('SUPABASE_ANON_KEY')].filter(Boolean) as string[],
);
const LLAVE_SERVICIO = llaves('SUPABASE_SECRET_KEYS')[0] ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (!PERMITIDAS.has(req.headers.get('apikey') ?? '')) return json({ error: 'apikey inválida' }, 401);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, LLAVE_SERVICIO, {
    auth: { persistSession: false },
  });
  const { data: fila } = await db.from('contingencia').select('estado, revisado').eq('id', 1).maybeSingle();
  let estado = (fila?.estado ?? null) as EstadoContingencia | null;
  let revisado = fila?.revisado as string | undefined;
  if (!fila || Date.now() - Date.parse(fila.revisado) > VIGENCIA_MS) {
    try {
      estado = await revisar(estado);
      revisado = new Date().toISOString();
      await db.from('contingencia').upsert({ id: 1, estado, revisado });
    } catch (e) {
      if (!estado) return json({ error: `No se pudo consultar aire.cdmx.gob.mx: ${e}` }, 502);
      estado = { ...estado, error: 'No se pudo consultar aire.cdmx.gob.mx; es el último estado conocido' };
    }
  }
  return json({ ...estado, revisado });
});
