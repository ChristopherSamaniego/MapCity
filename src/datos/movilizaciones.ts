// Marchas, concentraciones, rodadas y eventos masivos del día (Agenda de Movilizaciones de la SSC).
//
// La función `movilizaciones` de Supabase guarda la agenda, pero desde la nube no puede llegar a la
// SSC ni a los buscadores de OpenStreetMap; por eso el teléfono ayuda (sin que el conductor haga nada):
//  - si el servidor pide el PDF (`pedirPdf`), el teléfono lo baja de la SSC y se lo manda;
//  - si faltan lugares por ubicar (`faltan`), los busca con Photon y manda las coordenadas.
// Lo ubicado queda en el servidor, así que cada lugar se busca una sola vez para todos.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Buscar, Evento, Geo, Resultado, enZmvm, ubicar } from '../../supabase/functions/movilizaciones/agenda';
import { Capa } from './capa';
import { Punto } from '../motor/tipos';
import { Linea } from '../nav/geometria';
import { PHOTON } from '../nav/urls';

const URL_BASE = process.env.EXPO_PUBLIC_SUPABASE_URL;
const LLAVE = process.env.EXPO_PUBLIC_SUPABASE_KEY;
const FUNCION = `${URL_BASE}/functions/v1/movilizaciones`;
const PDF_SSC =
  'https://www.ssc.cdmx.gob.mx/storage/app/media/Movilizaciones/Agenda%20de%20Movilizaciones%20Sociales.pdf';
const K_AGENDA = 'mapcity:movilizaciones';
const K_FALLIDOS = 'mapcity:movilizaciones-sin-ubicar'; // lugares que este teléfono no pudo ubicar hoy
const VIGENCIA_MS = 30 * 60 * 1000;
const MAX_UBICAR = 30; // lugares por vuelta (~1 consulta por segundo a Photon)

export interface Movilizacion extends Evento, Punto {
  id: string;
}
export interface Agenda {
  fecha: string; // YYYY-MM-DD
  eventos: Movilizacion[];
}
interface Respuesta {
  fecha: string;
  eventos: Evento[];
  faltan?: { clave: string; lugar: string }[];
  pedirPdf?: boolean;
  error?: string;
}

const conPunto = (fecha: string, eventos: Evento[]): Agenda => ({
  fecha,
  eventos: eventos.map((e, i) => ({ ...e, id: `mov-${fecha}-${i}`, latitude: e.lat, longitude: e.lon })),
});

/** Fecha local del teléfono como YYYY-MM-DD. */
export const fechaLocal = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export async function cargarAgendaGuardada(): Promise<Agenda | null> {
  try {
    const raw = await AsyncStorage.getItem(K_AGENDA);
    const a = raw ? (JSON.parse(raw) as Agenda) : null;
    return a && a.fecha === fechaLocal() ? a : null;
  } catch {
    return null;
  }
}

async function llamar(init?: RequestInit): Promise<Respuesta> {
  const control = new AbortController();
  const t = setTimeout(() => control.abort(), 30000);
  try {
    const r = await fetch(FUNCION, {
      ...init,
      headers: { apikey: LLAVE!, ...(init?.headers as Record<string, string>) },
      signal: control.signal,
    });
    const j = (await r.json()) as Respuesta;
    if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
    return j;
  } finally {
    clearTimeout(t);
  }
}

/** Photon desde el teléfono, una consulta por segundo como mucho (es un servicio gratuito). */
let ultimaBusqueda = 0;
const buscarPhoton: Buscar = async (q: string): Promise<Resultado[]> => {
  const espera = ultimaBusqueda + 1000 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  ultimaBusqueda = Date.now();
  const url = `${PHOTON}?q=${encodeURIComponent(q)}&limit=5&bbox=-99.45,19.05,-98.75,19.95`;
  const r = await fetch(url, { headers: { 'User-Agent': 'MapCity/0.1' } });
  if (!r.ok) throw new Error(`Photon: ${r.status}`);
  const j = (await r.json()) as {
    features: { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> }[];
  };
  return j.features
    .map((f) => ({
      lon: f.geometry.coordinates[0],
      lat: f.geometry.coordinates[1],
      nombre: f.properties.name ?? '',
      numero: !!f.properties.housenumber,
    }))
    .filter((x) => enZmvm(x.lat, x.lon));
};

let ultimaConsulta = 0;
let ocupado = false;

/** Pide la agenda del día (y ayuda al servidor si hace falta). Devuelve la agenda nueva o null si no cambió. */
export async function actualizarMovilizaciones(forzar = false): Promise<Agenda | null> {
  if (!URL_BASE || !LLAVE || ocupado) return null;
  if (!forzar && Date.now() - ultimaConsulta < VIGENCIA_MS) return null;
  ocupado = true;
  ultimaConsulta = Date.now();
  try {
    let r = await llamar();

    // 1) El servidor no tiene la agenda de hoy: la baja el teléfono de la SSC y se la manda
    if (r.pedirPdf) {
      try {
        const pdf = await fetch(PDF_SSC);
        if (pdf.ok) {
          const bytes = await pdf.arrayBuffer();
          r = await llamar({ method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: bytes });
        }
      } catch {
        // la SSC no respondió: se usa lo que tenga el servidor
      }
    }

    // 2) Lugares sin ubicar: se buscan aquí y se mandan (los que no salen se reintentan mañana)
    if (r.faltan?.length && r.fecha) {
      const raw = await AsyncStorage.getItem(K_FALLIDOS);
      const guardado = raw ? (JSON.parse(raw) as { fecha: string; claves: string[] }) : null;
      const fallidos = new Set(guardado?.fecha === r.fecha ? guardado.claves : []);
      const ubicaciones: Record<string, Geo> = {};
      for (const f of r.faltan.filter((x) => !fallidos.has(x.clave)).slice(0, MAX_UBICAR)) {
        const g = await ubicar(f.lugar, buscarPhoton).catch(() => null);
        if (g) ubicaciones[f.clave] = g;
        else fallidos.add(f.clave);
      }
      await AsyncStorage.setItem(K_FALLIDOS, JSON.stringify({ fecha: r.fecha, claves: [...fallidos] }));
      if (Object.keys(ubicaciones).length)
        r = await llamar({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ubicaciones }),
        });
    }

    if (!r.fecha) return null;
    const agenda = conPunto(r.fecha, r.eventos);
    await AsyncStorage.setItem(K_AGENDA, JSON.stringify(agenda));
    return agenda;
  } catch {
    ultimaConsulta = 0; // sin red: se reintenta la próxima vez
    return null;
  } finally {
    ocupado = false;
  }
}

// ---------- Cuándo y dónde afectan ----------

const MIN = 60 * 1000;

/** Ventana de tiempo en que el evento afecta el tránsito (ms epoch del día de la agenda). */
export function ventana(e: Movilizacion, fecha: string): [number, number] {
  const [a, m, d] = fecha.split('-').map(Number);
  const dia = new Date(a, m - 1, d).getTime();
  if (!e.hora) return [dia + 7 * 60 * MIN, dia + 22 * 60 * MIN]; // "durante el día"
  const [h, mm] = e.hora.split(':').map(Number);
  const t = dia + (h * 60 + mm) * MIN;
  if (e.tipo === 'rodada') return [t - 15 * MIN, t + 3 * 60 * MIN];
  // Conciertos y partidos: la gente llega antes y sale todo junta al final
  if (e.tipo === 'evento' && (e.aforo ?? 0) >= 5000) return [t - 2 * 60 * MIN, t + 4 * 60 * MIN];
  if (e.tipo === 'evento') return [t - 60 * MIN, t + 3 * 60 * MIN];
  return [t - 30 * MIN, t + 3 * 60 * MIN];
}

/** ¿Estorba al tránsito? Las citas en oficinas con pocas personas no cierran calles. */
export const estorba = (e: Movilizacion) =>
  e.tipo === 'rodada' || (e.tipo === 'evento' ? (e.aforo ?? 0) >= 1000 : (e.aforo ?? 100) >= 50);

export function activa(e: Movilizacion, fecha: string, t = Date.now()) {
  const [ini, fin] = ventana(e, fecha);
  return t >= ini && t <= fin;
}

export function textoMovilizacion(e: Movilizacion): string {
  const que = e.tipo === 'rodada' ? 'Rodada' : e.tipo === 'evento' ? 'Evento' : 'Concentración';
  const personas = e.aforo ? ` · ${e.aforo.toLocaleString('es-MX')} personas` : '';
  return `${que} ${e.hora ? `a las ${e.hora}` : 'todo el día'}${personas}`;
}

export const iconoMovilizacion = (e: Movilizacion) => (e.tipo === 'rodada' ? '🚴' : e.tipo === 'evento' ? '🎟️' : '📢');

/** Capa de búsqueda de la agenda del día. */
export const capaAgenda = (a: Agenda | null) => new Capa<Movilizacion>(a ? [...a.eventos] : []);

/** Eventos que estorban a menos de 300 m de la ruta mientras vas pasando (de `salida` a `llegada`). */
export function movilizacionesEnRuta(capa: Capa<Movilizacion>, fecha: string, linea: Linea, salida: number, llegada: number) {
  return capa.sobreLinea(linea, (e) => (e.aprox ? 500 : 300)).filter((e) => {
    if (!estorba(e)) return false;
    const [ini, fin] = ventana(e, fecha);
    return ini <= llegada && fin >= salida;
  });
}

