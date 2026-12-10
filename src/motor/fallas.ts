// Detección pasiva de semáforos con posible falla (apagados o en intermitente).
//
// Idea: en un semáforo que funciona, una parte de los coches llega en rojo y se detiene. Si en los
// últimos minutos muchos coches lo cruzaron sin frenar, repartidos en varios ciclos, y ninguno se
// detuvo, es muy improbable que el semáforo esté funcionando normal. Si históricamente se detiene
// una fracción r de los coches, la probabilidad de que n coches independientes pasen todos sin
// detenerse es (1 − r)^n. Es lo que describen patentes de HERE para detectar fallas con datos de
// flotas; ninguna app de navegación para consumidores lo muestra.
//
// No hace falta conocer la fase del semáforo (que es justo lo que se pierde si está apagado):
// basta con su historia de paradas.

import { claveSentido, cruceDe } from './estimador';
import { Evento, Sector } from './tipos';

const VENTANA = 20 * 60 * 1000; // ms
const HISTORIA = 28 * 24 * 3600 * 1000;
const TRAMO = 2 * 60 * 1000; // pases en el mismo tramo de 2 min cuentan como uno (van en pelotón)
const MIN_TRAMOS = 5;
const MIN_ARRANQUES_HISTORIA = 20; // el semáforo debe tener historia de hacer que la gente se detenga
const PROB_MAX = 0.02;

export interface PosibleFalla {
  semaforoId: string; // el del cruce (cruceDe)
  sector: Sector;
  pases: number;
  probabilidad: number; // de que esto pase con el semáforo funcionando
}

interface Conteo {
  id: string;
  sector: Sector;
  arranquesHist: number;
  pasesHist: number;
  arranques: number;
  pases: number;
  tramos: Set<number>;
}

export function detectarFallas(eventos: Evento[], ahora: number): Map<string, PosibleFalla> {
  const grupos = new Map<string, Conteo>();
  for (const e of eventos) {
    if (e.t > ahora + 60000 || e.t < ahora - HISTORIA) continue;
    const k = claveSentido(e.semaforoId, e.sector);
    let g = grupos.get(k);
    if (!g)
      grupos.set(
        k,
        (g = { id: cruceDe(e.semaforoId), sector: e.sector, arranquesHist: 0, pasesHist: 0, arranques: 0, pases: 0, tramos: new Set() }),
      );
    const reciente = e.t >= ahora - VENTANA;
    if (e.tipo === 'arranque') {
      if (reciente) g.arranques++;
      else g.arranquesHist++;
    } else if (reciente) {
      g.pases++;
      g.tramos.add(Math.floor(e.t / TRAMO));
    } else g.pasesHist++;
  }
  const res = new Map<string, PosibleFalla>();
  for (const g of grupos.values()) {
    if (g.arranques > 0 || g.tramos.size < MIN_TRAMOS || g.arranquesHist < MIN_ARRANQUES_HISTORIA) continue;
    // Fracción de coches que normalmente se detienen (tope de 0.8: siempre hay quien llega en verde)
    const r = Math.min(0.8, g.arranquesHist / (g.arranquesHist + g.pasesHist));
    const probabilidad = (1 - r) ** g.tramos.size;
    if (probabilidad < PROB_MAX) {
      const previa = res.get(g.id);
      if (!previa || probabilidad < previa.probabilidad)
        res.set(g.id, { semaforoId: g.id, sector: g.sector, pases: g.pases, probabilidad });
    }
  }
  return res;
}
