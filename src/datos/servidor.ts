// Conexión con Supabase (vía su API REST, sin librerías extra).
// Configurar en .env:
//   EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
//   EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_...
// Sin configuración la app funciona igual, solo con los datos de este teléfono.

import { Evento, ParadaLibre, Sector } from '../motor/tipos';
import type { SemaforoAgregado } from './almacen';

const URL_BASE = process.env.EXPO_PUBLIC_SUPABASE_URL;
const LLAVE = process.env.EXPO_PUBLIC_SUPABASE_KEY;

export const servidorConfigurado = !!(URL_BASE && LLAVE);

function encabezados(extra: Record<string, string> = {}): Record<string, string> {
  const h: Record<string, string> = { apikey: LLAVE!, 'Content-Type': 'application/json', ...extra };
  // Las llaves "anon" antiguas son JWT y van también en Authorization; las nuevas (sb_publishable_) no
  if (LLAVE!.startsWith('eyJ')) h.Authorization = `Bearer ${LLAVE}`;
  return h;
}

interface Fila {
  semaforo_id: string;
  sector: Sector;
  tipo: 'arranque' | 'pase';
  t: string;
  distancia: number | null;
  espera: number | null;
  velocidad: number | null;
}

const aFila = (e: Evento): Fila => ({
  semaforo_id: e.semaforoId,
  sector: e.sector,
  tipo: e.tipo,
  t: new Date(e.t).toISOString(),
  distancia: e.tipo === 'arranque' ? e.distancia : null,
  espera: e.tipo === 'arranque' ? e.espera : null,
  velocidad: e.tipo === 'pase' ? e.velocidad : null,
});

const deFila = (f: Fila): Evento =>
  f.tipo === 'arranque'
    ? {
        tipo: 'arranque',
        semaforoId: f.semaforo_id,
        sector: f.sector,
        t: Date.parse(f.t),
        distancia: f.distancia ?? 0,
        espera: f.espera ?? 0,
      }
    : { tipo: 'pase', semaforoId: f.semaforo_id, sector: f.sector, t: Date.parse(f.t), velocidad: f.velocidad ?? 0 };

/**
 * Sube eventos (máx. 500 por llamada) mediante la función `subir_eventos`, que valida cada uno,
 * descarta los inválidos o viejos e ignora duplicados. Devuelve cuántos se guardaron.
 */
export async function subir(eventos: Evento[]): Promise<number> {
  if (!servidorConfigurado || !eventos.length) return 0;
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/subir_eventos`, {
    method: 'POST',
    headers: encabezados(),
    body: JSON.stringify({ eventos: eventos.map(aFila) }),
  });
  if (!r.ok) throw new Error(`Subida falló: ${r.status} ${await r.text()}`);
  return (await r.json()) as number;
}

async function rpc<T>(nombre: string, cuerpo: unknown): Promise<T> {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${nombre}`, {
    method: 'POST',
    headers: encabezados(),
    body: JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error(`${nombre} falló: ${r.status}`);
  return (await r.json()) as T;
}

/** Sube paradas sin semáforo conocido (máx. 500 por llamada). */
export async function subirParadas(paradas: ParadaLibre[]): Promise<number> {
  if (!servidorConfigurado || !paradas.length) return 0;
  return rpc<number>('subir_paradas', {
    paradas: paradas.map((p) => ({
      lat: p.latitude,
      lon: p.longitude,
      sector: p.sector,
      rumbo: p.rumbo % 360,
      t: new Date(p.t).toISOString(),
      espera: p.espera,
    })),
  });
}

/** Paradas de todos los usuarios en un rectángulo (máx. 0.1° de lado). */
export async function paradasEn(sur: number, oeste: number, norte: number, este: number): Promise<ParadaLibre[]> {
  if (!servidorConfigurado) return [];
  const filas = await rpc<{ lat: number; lon: number; sector: Sector; rumbo: number; t: string; espera: number }[]>(
    'paradas_en',
    { sur, oeste, norte, este },
  );
  return filas.map((f) => ({
    latitude: f.lat,
    longitude: f.lon,
    sector: f.sector,
    rumbo: f.rumbo,
    t: Date.parse(f.t),
    espera: f.espera,
  }));
}

/** Descarga los eventos de todos los usuarios para estos semáforos. */
export async function descargar(ids: string[]): Promise<Evento[]> {
  if (!servidorConfigurado || !ids.length) return [];
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/eventos_de`, {
    method: 'POST',
    headers: encabezados(),
    body: JSON.stringify({ ids: ids.slice(0, 300) }),
  });
  if (!r.ok) throw new Error(`Descarga falló: ${r.status}`);
  return ((await r.json()) as Fila[]).map(deFila);
}

/** Marca un semáforo que falta. Si ya había uno a menos de 15 m, suma una confirmación. */
export async function agregarSemaforoServidor(lat: number, lon: number): Promise<SemaforoAgregado> {
  if (!servidorConfigurado) throw new Error('Sin servidor configurado');
  const [f] = await rpc<{ id: number; marcas: number }[]>('agregar_semaforo', { lat, lon });
  return { id: f.id, marcas: f.marcas, lat, lon };
}

/** Semáforos agregados por los usuarios en un rectángulo (máx. 0.1° de lado). */
export async function semaforosAgregadosEn(sur: number, oeste: number, norte: number, este: number) {
  if (!servidorConfigurado) return [];
  return rpc<SemaforoAgregado[]>('semaforos_agregados_en', { sur, oeste, norte, este });
}
