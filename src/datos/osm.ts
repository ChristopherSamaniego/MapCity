// Ubicaciones de semáforos de la ZMVM.
//  - De OpenStreetMap (vehiculares y peatonales), incluidos en la app (src/datos/semaforos-zmvm.json):
//    funciona sin internet. Para actualizar: npm run semaforos
//  - De Mapillary (detectados por IA en fotos de calle) donde OSM no los tiene
//    (src/datos/semaforos-mapillary.json). Para actualizar: npm run semaforos:mapillary
//  - De la SSC: cruces que los policías registraron como semaforizados al atender choques
//    (src/datos/semaforos-ssc.json). Para actualizar: npm run hechos
//  - Descubiertos por la app donde no hay ninguno de los anteriores (registrarDetectados).
//  - Agregados a mano por los usuarios donde faltan (registrarAgregados), ids "usr-<n>".
// Datos © colaboradores de OpenStreetMap (ODbL), © Mapillary (CC BY-SA 4.0), SSC CDMX (CC-BY-4.0).

import datos from './semaforos-zmvm.json';
import datosMapillary from './semaforos-mapillary.json';
import datosSsc from './semaforos-ssc.json';
import { usarCruces } from '../motor/estimador';
import { distancia } from '../motor/geo';
import { Punto, Semaforo } from '../motor/tipos';

const TAM = 0.01; // grados (~1.1 km) por celda del índice

const DE_OSM: Semaforo[] = (datos.semaforos as number[][]).map(([id, lat, lon, tipo]) => ({
  id: `osm-${id}`,
  latitude: lat,
  longitude: lon,
  tipo: tipo === 1 ? 'peatonal' : 'vehicular',
}));
const DE_MAPILLARY: Semaforo[] = (datosMapillary.semaforos as [string, number, number][]).map(([id, lat, lon]) => ({
  id: `mly-${id}`,
  latitude: lat,
  longitude: lon,
  tipo: 'mapillary',
}));

const clave = (lat: number, lon: number) => `${Math.floor(lat / TAM)}:${Math.floor(lon / TAM)}`;

function indexar(lista: Semaforo[]) {
  const ind = new Map<string, Semaforo[]>();
  for (const s of lista) {
    const k = clave(s.latitude, s.longitude);
    if (!ind.has(k)) ind.set(k, []);
    ind.get(k)!.push(s);
  }
  return ind;
}

const DE_SSC: Semaforo[] = (datosSsc.semaforos as [string, number, number, number][]).map(([id, lat, lon]) => ({
  id: `ssc-${id}`,
  latitude: lat,
  longitude: lon,
  tipo: 'oficial',
}));

const indiceOsm = indexar([...DE_OSM, ...DE_MAPILLARY, ...DE_SSC]);
let detectados: Semaforo[] = [];
let indiceDetectados = new Map<string, Semaforo[]>();
const agregados = new Map<string, Semaforo>();
let indiceAgregados = new Map<string, Semaforo[]>();

export const actualizado: string = datos.actualizado;
export const totalOsm = DE_OSM.length;
export const totalMapillary = DE_MAPILLARY.length;
export const totalSsc = DE_SSC.length;
export const totalBase = DE_OSM.length + DE_MAPILLARY.length + DE_SSC.length;
export const totalDetectados = () => detectados.length;

/** Suma semáforos agregados por usuarios (los repetidos por id se reemplazan). */
export function registrarAgregados(lista: { id: number; lat: number; lon: number }[]) {
  for (const a of lista)
    agregados.set(`usr-${a.id}`, { id: `usr-${a.id}`, latitude: a.lat, longitude: a.lon, tipo: 'agregado' });
  indiceAgregados = indexar([...agregados.values()]);
}
export const totalAgregados = () => agregados.size;

/** Reemplaza la lista de semáforos descubiertos por la app. */
export function registrarDetectados(lista: Semaforo[]) {
  detectados = lista;
  indiceDetectados = indexar(lista);
}

export function enRectangulo(sur: number, oeste: number, norte: number, este: number): Semaforo[] {
  const res: Semaforo[] = [];
  for (let i = Math.floor(sur / TAM); i <= Math.floor(norte / TAM); i++)
    for (let j = Math.floor(oeste / TAM); j <= Math.floor(este / TAM); j++)
      for (const ind of [indiceOsm, indiceDetectados, indiceAgregados])
        for (const s of ind.get(`${i}:${j}`) ?? [])
          if (s.latitude >= sur && s.latitude <= norte && s.longitude >= oeste && s.longitude <= este) res.push(s);
  return res;
}

// --- Cruces: los semáforos a menos de 30 m uno de otro (uno por calle o por poste) se miden como uno solo ---
const MISMO_CRUCE = 30; // m
let porId: Map<string, Semaforo> | null = null;
const cruces = new Map<string, { id: string; miembros: string[] }>();

/** El cruce al que pertenece un semáforo y todos los semáforos que lo forman. */
function cruce(id: string): { id: string; miembros: string[] } {
  const conocido = cruces.get(id);
  if (conocido) return conocido;
  porId ??= new Map([...DE_OSM, ...DE_MAPILLARY, ...DE_SSC].map((s) => [s.id, s]));
  const base = porId.get(id);
  if (!base) return { id, miembros: [id] }; // descubierto o agregado: donde no había otro
  const miembros = new Set([id]);
  const faltan = [base];
  for (let s = faltan.pop(); s; s = faltan.pop())
    for (const x of cercanos(s, MISMO_CRUCE))
      if (porId.has(x.id) && !miembros.has(x.id)) {
        miembros.add(x.id);
        faltan.push(x);
      }
  const lista = [...miembros].sort();
  const c = { id: lista[0], miembros: lista };
  for (const m of lista) cruces.set(m, c);
  return c;
}
usarCruces((id) => cruce(id).id);

/** Estos semáforos y los demás de sus cruces. */
export const conSuCruce = (ids: string[]): string[] => [...new Set(ids.flatMap((id) => cruce(id).miembros))];

export function cercanos(p: Punto, radio: number): Semaforo[] {
  const g = radio / 111000 + 0.001;
  return enRectangulo(p.latitude - g, p.longitude - g, p.latitude + g, p.longitude + g).filter(
    (s) => distancia(p, s) <= radio,
  );
}
