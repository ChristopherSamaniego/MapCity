// Descubre semáforos que no están en OpenStreetMap.
//
// Idea: si muchos coches se detienen en el mismo punto, en el mismo sentido, y arrancan
// siguiendo un ciclo regular (los arranques caen cada C segundos), ahí hay un semáforo.
// Un alto, un tope o el tráfico también hacen que la gente se detenga, pero los arranques
// son al azar: no pasan la prueba de periodicidad. Además se descartan los puntos con una señal
// de ALTO vista por Mapillary.

import { agruparVerdes, estimarCiclo } from './estimador';
import { desplazar } from './geo';
import { EventoArranque, ParadaLibre, Punto, Sector, Semaforo } from './tipos';

const CELDA = 0.0004; // grados (~44 m)
const MIN_PARADAS = 8;
const MIN_PARES = 6;
const MIN_VERDES = 10; // inicios de verde distintos: con menos, salidas al azar pueden encajar con algún ciclo
const MIN_COHERENCIA = 0.6;
const DIST_CONOCIDO = 40; // m: si ya hay un semáforo de OSM ahí, no es nuevo
const REACCION = 2;
const VEL_ONDA = 5;

export interface Descubrimiento {
  semaforos: Semaforo[];
  eventos: EventoArranque[]; // las paradas convertidas en arranques del semáforo descubierto
}

const rad = (g: number) => (g * Math.PI) / 180;

function rumboMedio(rs: number[]): number {
  let s = 0;
  let c = 0;
  for (const r of rs) {
    s += Math.sin(rad(r));
    c += Math.cos(rad(r));
  }
  return ((Math.atan2(s, c) * 180) / Math.PI + 360) % 360;
}

/** Componentes conexas de celdas vecinas (mismo sentido). */
function agrupar(paradas: ParadaLibre[]): ParadaLibre[][] {
  const celdas = new Map<string, ParadaLibre[]>();
  for (const p of paradas) {
    const k = `${p.sector}:${Math.floor(p.latitude / CELDA)}:${Math.floor(p.longitude / CELDA)}`;
    if (!celdas.has(k)) celdas.set(k, []);
    celdas.get(k)!.push(p);
  }
  const visitadas = new Set<string>();
  const grupos: ParadaLibre[][] = [];
  for (const inicio of celdas.keys()) {
    if (visitadas.has(inicio)) continue;
    const grupo: ParadaLibre[] = [];
    const pila = [inicio];
    visitadas.add(inicio);
    while (pila.length) {
      const k = pila.pop()!;
      grupo.push(...celdas.get(k)!);
      const [s, i, j] = k.split(':');
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const v = `${s}:${Number(i) + a}:${Number(j) + b}`;
          if (celdas.has(v) && !visitadas.has(v)) {
            visitadas.add(v);
            pila.push(v);
          }
        }
    }
    grupos.push(grupo);
  }
  return grupos;
}

export function descubrir(
  paradas: ParadaLibre[],
  conocidosCerca: (p: Punto, radio: number) => Semaforo[],
  esAlto: (p: Punto) => boolean = () => false,
): Descubrimiento {
  const semaforos: Semaforo[] = [];
  const eventos: EventoArranque[] = [];

  for (const grupo of agrupar(paradas)) {
    if (grupo.length < MIN_PARADAS) continue;
    const sector = grupo[0].sector as Sector;
    const h = rumboMedio(grupo.map((p) => p.rumbo));
    const centro: Punto = {
      latitude: grupo.reduce((a, p) => a + p.latitude, 0) / grupo.length,
      longitude: grupo.reduce((a, p) => a + p.longitude, 0) / grupo.length,
    };
    // Posición de cada coche a lo largo de la calle (m, positivo = más adelante)
    const proy = grupo.map((p) => {
      const dy = (p.latitude - centro.latitude) * 111320;
      const dx = (p.longitude - centro.longitude) * 111320 * Math.cos(rad(centro.latitude));
      return dx * Math.sin(rad(h)) + dy * Math.cos(rad(h));
    });
    const orden = [...proy].sort((a, b) => a - b);
    const frente = orden[Math.floor(0.95 * (orden.length - 1))];
    const linea = desplazar(centro, h, frente + 3); // la línea de alto, un poco delante del primer coche

    // Si OSM ya tiene un semáforo ahí, no es nuevo
    if (conocidosCerca(linea, DIST_CONOCIDO).some((s) => s.tipo !== 'detectado')) continue;
    if (esAlto(linea)) continue;

    const dist = proy.map((x) => Math.max(0, frente - x) + 3);
    const verdes = grupo.map((p, i) => p.t - (REACCION + dist[i] / VEL_ONDA) * 1000);
    // Varios coches de la misma fila arrancan con el mismo verde: se juntan antes de buscar el ciclo.
    // Si no, sus diferencias de pocos segundos "encajan" con cualquier ciclo largo y un ALTO o un
    // embotellamiento (salidas al azar, una tras otra) parecería un semáforo.
    const distintos = agruparVerdes(verdes);
    if (distintos.length < MIN_VERDES) continue;
    const ciclo = estimarCiclo([distintos]);
    if (!ciclo || ciclo.pares < MIN_PARES || ciclo.coherencia < MIN_COHERENCIA) continue;

    // Id estable: celda de ~55 m de la línea de alto + sentido
    const id = `det-${sector}-${Math.round(linea.latitude * 2000)}-${Math.round(linea.longitude * 2000)}`;
    if (semaforos.some((s) => s.id === id)) continue;
    semaforos.push({ id, ...linea, tipo: 'detectado' });
    grupo.forEach((p, i) =>
      eventos.push({
        tipo: 'arranque',
        semaforoId: id,
        sector,
        t: p.t,
        distancia: Math.round(dist[i]),
        espera: p.espera,
      }),
    );
  }
  return { semaforos, eventos };
}

