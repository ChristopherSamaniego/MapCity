// Búsqueda de lugares (Photon) y cálculo de rutas (OSRM), ambos sobre OpenStreetMap y sin llave.
// Los servidores públicos son para uso moderado y pueden caerse: las rutas tienen otro de respaldo
// (respaldo.ts) y el buscador, el geocodificador del teléfono. Con muchos usuarios conviene hospedar
// los propios (ver servidores/LEEME.md y src/nav/urls.ts).

import { distancia } from '../motor/geo';
import { Punto } from '../motor/tipos';
import { crearLinea, Linea } from './geometria';
import { Maniobra } from './instrucciones';
import { pedirOsrm, traer } from './respaldo';
import { PHOTON } from './urls';

const ZMVM = '-99.45,19.05,-98.75,19.95'; // oeste, sur, este, norte
const ENCABEZADOS = { 'User-Agent': 'MapCity/0.1' };

export interface Lugar extends Punto {
  nombre: string;
  detalle: string;
}

export async function buscarLugares(texto: string, cerca?: Punto | null): Promise<Lugar[]> {
  const q = texto.trim();
  if (q.length < 3) return [];
  let url = `${PHOTON}?q=${encodeURIComponent(q)}&limit=6&bbox=${ZMVM}`;
  if (cerca) url += `&lat=${cerca.latitude.toFixed(2)}&lon=${cerca.longitude.toFixed(2)}`;
  const r = await traer(url, { headers: ENCABEZADOS }, 6000);
  if (!r.ok) throw new Error(`Búsqueda falló: ${r.status}`);
  const json = (await r.json()) as {
    features: { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> }[];
  };
  const lugares = json.features.map(({ geometry, properties: p }) => {
    const calle = [p.street, p.housenumber].filter(Boolean).join(' ');
    const nombre = p.name ?? (calle || 'Lugar sin nombre');
    const partes = [p.name ? calle : '', p.locality ?? p.district, p.city ?? p.state].filter(
      (x, i, arr): x is string => !!x && arr.indexOf(x) === i,
    );
    return {
      nombre,
      detalle: partes.join(', '),
      latitude: geometry.coordinates[1],
      longitude: geometry.coordinates[0],
    };
  });
  if (!cerca) return lugares;
  // Reordena: relevancia de Photon + 1 lugar de penalización por cada 5 km de distancia.
  // Así "Bosque de Chapultepec" no te manda a una calle de Tecámac con el mismo nombre.
  const puntaje = (l: Lugar, i: number) => i + distancia(cerca, l) / 5000;
  return lugares
    .map((l, i) => ({ l, p: puntaje(l, i) }))
    .sort((x, y) => x.p - y.p)
    .map((x) => x.l);
}

export interface Carril {
  flechas: string[]; // indicaciones pintadas: straight, left, slight right, uturn...
  sirve: boolean; // sirve para la maniobra
}

export interface Paso extends Maniobra {
  a: number; // m desde el inicio de la ruta donde ocurre la maniobra
  ubicacion: Punto;
  carriles?: Carril[]; // solo si OpenStreetMap tiene los carriles de ese cruce (turn:lanes)
}

export interface Ruta {
  linea: Linea;
  distancia: number; // m
  duracion: number; // s (sin contar semáforos)
  pasos: Paso[];
  velocidades: { hasta: number; v: number }[]; // m/s sin tráfico, hasta cada distancia de la ruta
  cuota: boolean; // probablemente pasa por una autopista de cuota (por nombre/clave del tramo; OSRM no siempre marca "toll")
}

export interface PasoOsrm {
  distance: number;
  duration?: number;
  name: string;
  ref?: string;
  intersections?: { classes?: string[]; lanes?: { valid: boolean; indications: string[] }[] }[];
  maneuver: { type: string; modifier?: string; exit?: number; location: [number, number] };
}

// Las federales de cuota llevan "D" en la clave (MEX 95D, MEX 57D...). En la ZMVM, además, las urbanas concesionadas.
const CUOTA_NOMBRE = /autopista|supervia|supervía|viaducto bicentenario|circuito exterior mexiquense|viaducto elevado/i;
export function esCuota(s: PasoOsrm): boolean {
  if (s.distance < 300) return false;
  if (s.intersections?.some((i) => i.classes?.includes('toll'))) return true;
  if (s.ref && /\b\d+D\b/.test(s.ref)) return true;
  return CUOTA_NOMBRE.test(s.name);
}

/** Carriles al llegar a la maniobra (los da OSRM en la intersección donde ocurre), si sirven de algo. */
function carrilesDe(s: PasoOsrm): Carril[] | undefined {
  const lanes = s.intersections?.[0]?.lanes;
  if (!lanes || lanes.length < 2) return undefined;
  const carriles = lanes.map((l) => ({ flechas: l.indications, sirve: l.valid }));
  // Si todos sirven no hay nada que decir
  return carriles.every((c) => c.sirve) ? undefined : carriles;
}

/** Hasta 3 rutas alternativas. `rumbo` (grados) evita que proponga dar vuelta en U al recalcular. */
export function calcularRutas(origen: Punto, destino: Punto, rumbo?: number | null): Promise<Ruta[]> {
  return pedirRutas([origen, destino], rumbo);
}

/** Una ruta pasando por varias paradas, en ese orden. OSRM no da alternativas con paradas. */
export async function calcularRutaPor(
  origen: Punto,
  paradas: Punto[],
  destino: Punto,
  rumbo?: number | null,
): Promise<Ruta | null> {
  const [r] = await pedirRutas([origen, ...paradas, destino], rumbo);
  return r ?? null;
}

async function pedirRutas(puntos: Punto[], rumbo?: number | null): Promise<Ruta[]> {
  const coords = puntos.map((p) => `${p.longitude},${p.latitude}`).join(';');
  const consulta = `${coords}?overview=full&geometries=geojson&steps=true&alternatives=${puntos.length === 2 ? 3 : 'false'}`;
  const conRumbo = rumbo != null ? `&bearings=${Math.round(rumbo) % 360},60${';'.repeat(puntos.length - 1)}` : '';
  interface Respuesta {
    code: string;
    routes: {
      distance: number;
      duration: number;
      geometry: { coordinates: [number, number][] };
      legs: { steps: PasoOsrm[] }[];
    }[];
  }
  let json = await pedirOsrm<Respuesta>(consulta + conRumbo);
  // Ninguna calle cerca va hacia ese rumbo (estacionamiento, brújula mal): mejor una ruta sin él que nada
  if (json.code !== 'Ok' && conRumbo) json = await pedirOsrm<Respuesta>(consulta);
  if (json.code !== 'Ok') throw new Error(`Sin ruta: ${json.code}`);
  return json.routes.map((ruta) => {
    const linea = crearLinea(ruta.geometry.coordinates.map(([lon, lat]) => ({ latitude: lat, longitude: lon })));
    let a = 0;
    const pasos: Paso[] = [];
    const velocidades: Ruta['velocidades'] = [];
    // Con parada: se quita la llegada intermedia (mide 0 m) y la salida desde la parada se vuelve la
    // maniobra "parada" (conserva su distancia hasta la siguiente vuelta).
    const todos = ruta.legs.flatMap((l, i) =>
      l.steps
        .filter((s) => !(i < ruta.legs.length - 1 && s.maneuver.type === 'arrive'))
        .map((s) => (i > 0 && s.maneuver.type === 'depart' ? { ...s, maneuver: { ...s.maneuver, type: 'parada' } } : s)),
    );
    const cuota = todos.some((s) => esCuota(s));
    for (const s of todos) {
      pasos.push({
        tipo: s.maneuver.type,
        modificador: s.maneuver.modifier,
        salida: s.maneuver.exit,
        calle: s.name,
        a,
        ubicacion: { latitude: s.maneuver.location[1], longitude: s.maneuver.location[0] },
        carriles: carrilesDe(s),
      });
      a += s.distance;
      if (s.distance > 0 && s.duration) velocidades.push({ hasta: a, v: s.distance / s.duration });
    }
    return { linea, distancia: ruta.distance, duracion: ruta.duration, pasos, velocidades, cuota };
  });
}
