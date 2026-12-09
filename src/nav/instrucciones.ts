// Indicaciones en español a partir de las maniobras de OSRM.

export interface Maniobra {
  tipo: string; // depart, turn, new name, continue, merge, on ramp, off ramp, fork, end of road, roundabout, rotary, arrive...
  modificador?: string; // left, right, slight left, slight right, sharp left, sharp right, straight, uturn
  salida?: number; // número de salida en glorietas
  calle: string;
}

const LADO: Record<string, string> = {
  left: 'a la izquierda',
  right: 'a la derecha',
  'slight left': 'ligeramente a la izquierda',
  'slight right': 'ligeramente a la derecha',
  'sharp left': 'cerrado a la izquierda',
  'sharp right': 'cerrado a la derecha',
  straight: 'derecho',
};

const ORDINAL = ['', 'primera', 'segunda', 'tercera', 'cuarta', 'quinta', 'sexta', 'séptima', 'octava'];

const en = (calle: string) => (calle ? ` en ${calle}` : '');
const hacia = (calle: string) => (calle ? ` hacia ${calle}` : '');

export function textoManiobra(m: Maniobra): string {
  const lado = LADO[m.modificador ?? ''] ?? '';
  const izqDer = m.modificador?.includes('left') ? 'a la izquierda' : 'a la derecha';
  if (m.modificador === 'uturn' && m.tipo !== 'arrive' && m.tipo !== 'parada') return `Da vuelta en U${en(m.calle)}`;
  switch (m.tipo) {
    case 'depart':
      return `Sal${hacia(m.calle) || ' por la calle'}`;
    case 'arrive':
      return 'Llegaste a tu destino';
    case 'parada':
      return 'Llegas a tu parada';
    case 'turn':
    case 'end of road':
      if (m.modificador === 'straight') return `Sigue derecho${en(m.calle)}`;
      return `${m.tipo === 'end of road' ? 'Al final de la calle, gira' : 'Gira'} ${lado}${en(m.calle)}`;
    case 'merge':
      return `Incorpórate ${izqDer}${en(m.calle)}`;
    case 'on ramp':
      return `Toma la rampa ${izqDer}${hacia(m.calle)}`;
    case 'off ramp':
      return `Toma la salida ${izqDer}${hacia(m.calle)}`;
    case 'fork':
      return `En la bifurcación, mantente ${izqDer}${hacia(m.calle)}`;
    case 'roundabout':
    case 'rotary':
    case 'roundabout turn':
      return m.salida && ORDINAL[m.salida]
        ? `En la glorieta, toma la ${ORDINAL[m.salida]} salida${hacia(m.calle)}`
        : `Entra a la glorieta${hacia(m.calle)}`;
    case 'exit roundabout':
    case 'exit rotary':
      return `Sal de la glorieta${hacia(m.calle)}`;
    default:
      // continue, new name, notification...
      return `Continúa${m.calle ? ` por ${m.calle}` : ' derecho'}`;
  }
}

/** Flecha para el aviso de la siguiente maniobra. */
export function iconoManiobra(m: Maniobra): string {
  if (m.tipo === 'arrive' || m.tipo === 'parada') return '⚑';
  if (m.tipo === 'roundabout' || m.tipo === 'rotary' || m.tipo === 'roundabout turn') return '⟳';
  switch (m.modificador) {
    case 'uturn':
      return '↶';
    case 'left':
    case 'sharp left':
      return '←';
    case 'right':
    case 'sharp right':
      return '→';
    case 'slight left':
      return '↖';
    case 'slight right':
      return '↗';
    default:
      return '↑';
  }
}
