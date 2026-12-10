// Detector pasivo: recibe muestras de GPS (1 por segundo) y produce eventos.
// El conductor no hace nada. Inspirado en el método de Amap/Gaode (patente CN114463969A):
// registrar cuándo los vehículos se detienen y arrancan en cada cruce.

import { difAngulo, distancia, rumbo, sectorDe } from './geo';
import { Evento, ParadaLibre, Punto, Sector, Semaforo } from './tipos';

export interface Muestra extends Punto {
  t: number; // ms epoch (usar la hora del GPS, no la del teléfono)
  velocidad: number | null; // m/s, null si el GPS no la da
  rumbo: number | null; // grados, null si el GPS no lo da
}

export type BuscarCercanos = (p: Punto, radio: number) => Semaforo[];

const V_DETENIDO = 1.0; // m/s: por debajo se considera detenido
const T_DETENIDO = 3000; // ms detenido para contar como parada
const V_ARRANQUE = 1.5; // m/s: por encima, arrancó
const V_PASE = 6; // m/s (~22 km/h): cruzar a esta velocidad mínima cuenta como "pase en verde"
const RADIO_PARADA = 100; // m: semáforo delante a lo más a esta distancia al detenerse
const RADIO_APROX = 80; // m: empieza a seguir un posible pase
const ANGULO = 40; // grados de tolerancia entre el rumbo y el semáforo
const DIST_CRUCE = 20; // m: se considera que pasó por el semáforo
const AVANCE_CRUCE = 12; // m que debe avanzar desde donde estaba detenido
const TIMEOUT_SALIDA = 60000; // ms para confirmar que cruzó tras arrancar

export interface Objetivo {
  semaforo: Semaforo;
  sector: Sector;
  distancia: number;
}

/** Semáforo más cercano que está delante del vehículo. */
export function semaforoAdelante(
  p: Punto,
  rumboVehiculo: number | null,
  cercanos: BuscarCercanos,
  radio: number,
): Objetivo | null {
  if (rumboVehiculo == null) return null;
  let mejor: Objetivo | null = null;
  for (const s of cercanos(p, radio)) {
    const d = distancia(p, s);
    if (d > radio) continue;
    // Muy cerca, el rumbo al nodo es ruidoso: se acepta
    if (d > 15 && difAngulo(rumbo(p, s), rumboVehiculo) > ANGULO) continue;
    if (!mejor || d < mejor.distancia) mejor = { semaforo: s, sector: sectorDe(rumboVehiculo), distancia: d };
  }
  return mejor;
}

type Estado =
  | { modo: 'movimiento' }
  | { modo: 'deteniendose'; desde: number }
  | { modo: 'detenido'; desde: number; objetivo: Objetivo | null }
  | { modo: 'saliendo'; paradaDesde: number; tArranque: number; desde: Punto; objetivo: Objetivo; dMin: number };

interface Aproximacion {
  objetivo: Objetivo;
  dMin: number;
  tMin: number;
  vMin: number;
  vEnMin: number;
}

// Paradas sin semáforo conocido (para descubrir semáforos que faltan en el mapa)
const LIBRE_ESPERA_MIN = 5; // s
const LIBRE_ESPERA_MAX = 180; // s: más es estacionarse, no un semáforo
const LIBRE_GRACIA = 60000; // ms: se ignoran las paradas del primer minuto (salir del estacionamiento)
const LIBRE_AVANCE = 30; // m que debe avanzar tras arrancar para confirmar
const LIBRE_V_CONFIRMA = 5; // m/s que debe alcanzar (circula de verdad, no maniobra)
const LIBRE_TIMEOUT = 30000; // ms para confirmar

interface Libre {
  punto: Punto;
  rumbo: number;
  desde: number;
  tArranque: number | null;
  vMax: number;
}

export class Detector {
  private estado: Estado = { modo: 'movimiento' };
  private previa: Muestra | null = null;
  private ultimoRumbo: number | null = null;
  private aprox: Aproximacion | null = null;
  private libre: Libre | null = null;
  private inicio: number | null = null;
  private paradas: ParadaLibre[] = [];

  constructor(private cercanos: BuscarCercanos) {}

  /** Devuelve (y vacía) las paradas sin semáforo conocido confirmadas desde la última llamada. */
  tomarParadas(): ParadaLibre[] {
    const p = this.paradas;
    this.paradas = [];
    return p;
  }

  private seguirLibre(m: Muestra, v: number) {
    const l = this.libre;
    if (!l) return;
    if (l.tArranque == null) {
      if (v >= V_ARRANQUE) l.tArranque = m.t;
      return;
    }
    l.vMax = Math.max(l.vMax, v);
    const espera = (l.tArranque - l.desde) / 1000;
    if (distancia(m, l.punto) >= LIBRE_AVANCE && l.vMax >= LIBRE_V_CONFIRMA) {
      if (espera >= LIBRE_ESPERA_MIN && espera <= LIBRE_ESPERA_MAX)
        this.paradas.push({
          latitude: Math.round(l.punto.latitude * 1e5) / 1e5,
          longitude: Math.round(l.punto.longitude * 1e5) / 1e5,
          sector: sectorDe(l.rumbo),
          rumbo: Math.round(l.rumbo),
          t: l.tArranque,
          espera: Math.round(espera),
        });
      this.libre = null;
    } else if (v < V_DETENIDO || m.t - l.tArranque > LIBRE_TIMEOUT) {
      this.libre = null; // avanzó en la fila y volvió a parar, o no se confirmó
    }
  }

  get rumboActual() {
    return this.ultimoRumbo;
  }

  get detenido() {
    return this.estado.modo === 'detenido';
  }

  procesar(m: Muestra): Evento[] {
    const eventos: Evento[] = [];
    const v = this.velocidad(m);
    this.inicio ??= m.t;
    this.seguirLibre(m, v);

    // El rumbo solo es confiable en movimiento
    if (v > 2) {
      if (m.rumbo != null && m.rumbo >= 0) this.ultimoRumbo = m.rumbo;
      else if (this.previa && distancia(this.previa, m) > 3) this.ultimoRumbo = rumbo(this.previa, m);
    }

    const e = this.estado;
    switch (e.modo) {
      case 'movimiento': {
        const pase = this.seguirPase(m, v);
        if (pase) eventos.push(pase);
        if (v < V_DETENIDO) this.estado = { modo: 'deteniendose', desde: m.t };
        break;
      }
      case 'deteniendose': {
        if (v >= V_DETENIDO) this.estado = { modo: 'movimiento' };
        else if (m.t - e.desde >= T_DETENIDO) {
          this.aprox = null; // se detuvo: ya no es un pase
          const objetivo = semaforoAdelante(m, this.ultimoRumbo, this.cercanos, RADIO_PARADA);
          this.estado = { modo: 'detenido', desde: e.desde, objetivo };
          // Sin semáforo de OSM delante: se registra para descubrir semáforos nuevos.
          // (En los ya descubiertos también, para seguir afinándolos con datos de todos.)
          if (
            (!objetivo || objetivo.semaforo.tipo === 'detectado') &&
            this.ultimoRumbo != null &&
            m.t - (this.inicio ?? m.t) >= LIBRE_GRACIA
          )
            this.libre = {
              punto: { latitude: m.latitude, longitude: m.longitude },
              rumbo: this.ultimoRumbo,
              desde: e.desde,
              tArranque: null,
              vMax: 0,
            };
        }
        break;
      }
      case 'detenido': {
        if (v >= V_ARRANQUE) {
          this.estado = e.objetivo
            ? {
                modo: 'saliendo',
                paradaDesde: e.desde,
                tArranque: m.t,
                desde: { latitude: m.latitude, longitude: m.longitude },
                objetivo: e.objetivo,
                dMin: distancia(m, e.objetivo.semaforo),
              }
            : { modo: 'movimiento' };
        }
        break;
      }
      case 'saliendo': {
        const d = distancia(m, e.objetivo.semaforo);
        // Detenido casi encima del punto del mapa, avanzar un par de metros en la fila no es cruzar
        const avance = distancia(m, e.desde);
        const cruzo = avance >= AVANCE_CRUCE && (d < 8 || (e.dMin < DIST_CRUCE && d > e.dMin + 5));
        e.dMin = Math.min(e.dMin, d);
        if (cruzo) {
          eventos.push({
            tipo: 'arranque',
            semaforoId: e.objetivo.semaforo.id,
            sector: e.objetivo.sector,
            t: e.tArranque,
            distancia: Math.round(e.objetivo.distancia),
            espera: Math.round((e.tArranque - e.paradaDesde) / 1000),
          });
          this.estado = { modo: 'movimiento' };
        } else if (v < V_DETENIDO) {
          // Avanzó un poco en la fila y se volvió a detener: no se usa
          this.estado = { modo: 'deteniendose', desde: m.t };
        } else if (m.t - e.tArranque > TIMEOUT_SALIDA) {
          this.estado = { modo: 'movimiento' };
        }
        break;
      }
    }

    this.previa = m;
    return eventos;
  }

  private seguirPase(m: Muestra, v: number): Evento | null {
    if (!this.aprox) {
      const obj = semaforoAdelante(m, this.ultimoRumbo, this.cercanos, RADIO_APROX);
      // Solo cuenta si viene de lejos (evita contar como "pase" la salida tras un arranque)
      if (obj && obj.distancia >= 30) this.aprox = { objetivo: obj, dMin: obj.distancia, tMin: m.t, vMin: v, vEnMin: v };
      return null;
    }
    const a = this.aprox;
    const d = distancia(m, a.objetivo.semaforo);
    a.vMin = Math.min(a.vMin, v);
    if (d < a.dMin) {
      a.dMin = d;
      a.tMin = m.t;
      a.vEnMin = v;
    } else if (d > a.dMin + 8 || d > 150) {
      this.aprox = null;
      if (a.dMin < DIST_CRUCE && a.vMin >= V_PASE) {
        return {
          tipo: 'pase',
          semaforoId: a.objetivo.semaforo.id,
          sector: a.objetivo.sector,
          t: a.tMin,
          velocidad: Math.round(a.vEnMin * 10) / 10,
        };
      }
    }
    return null;
  }

  private velocidad(m: Muestra): number {
    if (m.velocidad != null && m.velocidad >= 0) return m.velocidad;
    if (!this.previa || m.t <= this.previa.t) return 0;
    return distancia(this.previa, m) / ((m.t - this.previa.t) / 1000);
  }
}
