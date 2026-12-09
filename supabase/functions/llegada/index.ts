// "Compartir mi llegada". La app crea un viaje compartido al navegar y manda su posición y hora estimada
// de llegada cada ~30 s; quien recibe el enlace ve un texto con la hora de llegada y un enlace al mapa.
//
//   GET  ?id=XXXX                                   → texto para quien recibe el enlace (sin llave)
//   POST { accion: 'crear', destino }               → { id, token, url }      (requiere apikey)
//   POST { accion: 'actualizar', id, token, lat, lon, llegada, restante }      (requiere apikey)
//   POST { accion: 'terminar', id, token }                                     (requiere apikey)
//
// Supabase convierte las respuestas text/html de GET en text/plain, así que la vista es texto plano.
// Solo el teléfono que creó el viaje tiene el token (aquí se guarda su sha256). Los viajes caducan solos.

import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type',
};
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
const texto = (t: string, status = 200) =>
  new Response(t, {
    status,
    headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });

function llaves(variable: string): string[] {
  try {
    return Object.values(JSON.parse(Deno.env.get(variable) ?? '{}')) as string[];
  } catch {
    return [];
  }
}
const PERMITIDAS = new Set(
  [...llaves('SUPABASE_PUBLISHABLE_KEYS'), Deno.env.get('SUPABASE_ANON_KEY')].filter(Boolean) as string[],
);
const LLAVE_SERVICIO = llaves('SUPABASE_SECRET_KEYS')[0] ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(Deno.env.get('SUPABASE_URL')!, LLAVE_SERVICIO, { auth: { persistSession: false } });

async function sha256(x: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const ALFABETO = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const aleatorio = (n: number) =>
  [...crypto.getRandomValues(new Uint8Array(n))].map((b) => ALFABETO[b % ALFABETO.length]).join('');

const hora = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Mexico_City' }).format(
    new Date(iso),
  );
const hace = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return s < 60 ? `hace ${s} s` : `hace ${Math.round(s / 60)} min`;
};
const km = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

interface Viaje {
  id: string;
  token_hash: string;
  destino: string;
  lat: number | null;
  lon: number | null;
  llegada: string | null;
  restante: number | null;
  terminado: boolean;
  actualizado: string;
  expira: string;
}

async function vista(id: string): Promise<Response> {
  const { data } = await db.from('viajes_compartidos').select('*').eq('id', id).maybeSingle<Viaje>();
  if (!data || Date.parse(data.expira) < Date.now())
    return texto('MapCity\n\nEste viaje ya no se está compartiendo.', 404);
  const lineas = ['MapCity · viaje compartido', ''];
  if (data.terminado) {
    lineas.push(`Ya llegó a ${data.destino} (${hora(data.actualizado)}).`);
  } else {
    lineas.push(`Va en camino a ${data.destino}.`);
    if (data.llegada)
      lineas.push(
        `Llega aprox. a las ${hora(data.llegada)}${data.restante != null ? ` (faltan ${km(data.restante)})` : ''}.`,
      );
    lineas.push(`Actualizado ${hace(data.actualizado)}.`);
    if (Date.now() - Date.parse(data.actualizado) > 5 * 60 * 1000)
      lineas.push('(Hace rato que no se actualiza: puede estar sin señal.)');
  }
  if (data.lat != null && data.lon != null)
    lineas.push('', `Dónde va: https://www.google.com/maps/search/?api=1&query=${data.lat},${data.lon}`);
  lineas.push('', 'Recarga la página para ver la posición más reciente.');
  return texto(lineas.join('\n'));
}

async function propio(id: unknown, token: unknown): Promise<Viaje | null> {
  if (typeof id !== 'string' || typeof token !== 'string' || id.length > 20 || token.length > 100) return null;
  const { data } = await db.from('viajes_compartidos').select('*').eq('id', id).maybeSingle<Viaje>();
  if (!data || data.token_hash !== (await sha256(token)) || Date.parse(data.expira) < Date.now()) return null;
  return data;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);

  if (req.method === 'GET') {
    const id = url.searchParams.get('id');
    if (!id || id.length > 20) return texto('MapCity\n\nEnlace incompleto.', 400);
    return vista(id);
  }
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  if (!PERMITIDAS.has(req.headers.get('apikey') ?? '')) return json({ error: 'Llave inválida' }, 401);

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await req.json();
  } catch {
    return json({ error: 'JSON inválido' }, 400);
  }

  if (cuerpo.accion === 'crear') {
    const destino = String(cuerpo.destino ?? '').trim().slice(0, 80) || 'su destino';
    // Limpieza de viajes caducados (de hace más de un día)
    await db
      .from('viajes_compartidos')
      .delete()
      .lt('expira', new Date(Date.now() - 86400000).toISOString());
    const id = aleatorio(10);
    const token = aleatorio(32);
    const { error } = await db
      .from('viajes_compartidos')
      .insert({ id, token_hash: await sha256(token), destino });
    if (error) return json({ error: 'No se pudo crear' }, 500);
    return json({ id, token, url: `${url.origin}${url.pathname}?id=${id}` });
  }

  const viaje = await propio(cuerpo.id, cuerpo.token);
  if (!viaje) return json({ error: 'Viaje no encontrado' }, 404);

  if (cuerpo.accion === 'actualizar') {
    const lat = Number(cuerpo.lat);
    const lon = Number(cuerpo.lon);
    const llegada = Number(cuerpo.llegada);
    const restante = Number(cuerpo.restante);
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return json({ error: 'Posición inválida' }, 400);
    const { error } = await db
      .from('viajes_compartidos')
      .update({
        lat: Math.round(lat * 1e5) / 1e5,
        lon: Math.round(lon * 1e5) / 1e5,
        llegada: Number.isFinite(llegada) ? new Date(llegada).toISOString() : null,
        restante: Number.isFinite(restante) ? Math.round(restante) : null,
        actualizado: new Date().toISOString(),
      })
      .eq('id', viaje.id);
    return error ? json({ error: 'No se pudo actualizar' }, 500) : json({ ok: true });
  }

  if (cuerpo.accion === 'terminar') {
    const ahora = new Date();
    const { error } = await db
      .from('viajes_compartidos')
      .update({
        terminado: true,
        actualizado: ahora.toISOString(),
        expira: new Date(ahora.getTime() + 30 * 60 * 1000).toISOString(),
      })
      .eq('id', viaje.id);
    return error ? json({ error: 'No se pudo terminar' }, 500) : json({ ok: true });
  }

  return json({ error: 'Acción desconocida' }, 400);
});
