export type Sector = 'N' | 'E' | 'S' | 'O';
export type Fase = 'verde' | 'amarillo' | 'rojo';

export interface Punto {
  latitude: number;
  longitude: number;
}

/**
 * Semáforo (solo ubicación). Viene de OpenStreetMap ('vehicular' / 'peatonal'), de fotos de
 * calle analizadas por Mapillary ('mapillary'), de registros de la SSC ('oficial') o lo
 * descubrió la app porque muchos coches se detienen ahí siguiendo un ciclo ('detectado').
 */
export interface Semaforo extends Punto {
  id: string;
  tipo: 'vehicular' | 'peatonal' | 'mapillary' | 'oficial' | 'detectado' | 'agregado';
}

/**
 * Un coche se detuvo y arrancó en un punto SIN semáforo conocido delante.
 * Sirve para descubrir semáforos que faltan en el mapa.
 */
export interface ParadaLibre extends Punto {
  sector: Sector;
  rumbo: number; // grados
  t: number; // ms epoch en que arrancó
  espera: number; // s detenido
}

/**
 * Un coche estuvo detenido frente al semáforo y arrancó (y luego sí cruzó).
 * Es la pista principal: poco después de un inicio de verde, la fila arranca.
 */
export interface EventoArranque {
  tipo: 'arranque';
  semaforoId: string;
  sector: Sector; // hacia dónde iba el coche (cada sentido tiene su propia fase)
  t: number; // ms epoch (hora del GPS) en que empezó a moverse
  distancia: number; // m entre el coche detenido y el semáforo
  espera: number; // s que estuvo detenido
}

/** Un coche cruzó el semáforo sin frenar: en ese momento estaba en verde (o amarillo). */
export interface EventoPase {
  tipo: 'pase';
  semaforoId: string;
  sector: Sector;
  t: number;
  velocidad: number; // m/s
}

export type Evento = EventoArranque | EventoPase;

/** Plan estimado de un semáforo para un sentido. */
export interface Plan {
  ciclo: number; // s
  verde: number; // s
  amarillo: number; // s
  rojo: number; // s
  inicioVerde: number; // ms epoch de algún inicio de verde (sirve como referencia de fase)
  confianza: number; // 0..1
  muestras: number; // arranques usados
  fuente: 'en_vivo' | 'historico';
  validoHasta: number; // ms epoch
}

export interface Estado {
  fase: Fase;
  restante: number; // s
}
