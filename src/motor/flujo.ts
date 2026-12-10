// Tráfico propio de MapCity (igual en Android y iPhone): qué tan rápido avanza cada calle, medido por
// los teléfonos al manejar, sin que el conductor haga nada.
//
// La ciudad se divide en cuadros de ~160 m. Al cruzar uno se anota el cuadro, hacia dónde ibas y a qué
// velocidad; nunca quién eres ni el recorrido. Los primeros y últimos 500 m de cada viaje no cuentan,
// para que no se sepa de dónde sales ni a dónde llegas, y la hora se redondea a 5 minutos.

import { type Linea, puntoEn, rumboEn } from '../nav/geometria';
import type { Muestra } from './detector';
import { distancia, rumbo } from './geo';
import type { Punto } from './tipos';
import { factorHora } from './trafico';

export const CUADRO = 0.0015; // grados (~160 m); el servidor usa el mismo
export const octante = (grados: number) => Math.round(grados / 45) % 8; // 0 = norte, 2 = oriente...
export const cuadroDe = (p: Punto): [number, number] => [Math.floor(p.latitude / CUADRO), Math.floor(p.longitude / CUADRO)];

// En un cuadro caben varias calles paralelas. Para no confundirlas se anota también por qué carril lo
// cruzas: a cuántos metros del centro del cuadro pasa la recta por la que vas, y de qué lado. En una calle
// recta eso vale lo mismo en cualquier punto del cuadro, así que no depende de dónde se mida.
export const CARRIL = 25; // m
const CARRILES = 4; // a cada lado del centro
/** Metros (a la derecha, +; a la izquierda, -) del centro del cuadro a la recta que pasa por `p` con ese rumbo. */
export function ladoDe(i: number, j: number, p: Punto, grados: number): number {
  const lat = (i + 0.5) * CUADRO;
  const norte = (p.latitude - lat) * 111320;
  const oriente = (p.longitude - (j + 0.5) * CUADRO) * 111320 * Math.cos((lat * Math.PI) / 180);
  const g = (grados * Math.PI) / 180;
  return oriente * Math.cos(g) - norte * Math.sin(g);
}
/** Dirección y carril en un solo número (8 a 79): es lo que se guarda como `dir`. */
export const codigo = (oct: number, carril: number) => 8 + oct + 8 * (Math.max(-CARRILES, Math.min(CARRILES, carril)) + CARRILES);
export const codigoEn = (i: number, j: number, p: Punto, grados: number) =>
  codigo(octante(grados), Math.round(ladoDe(i, j, p, grados) / CARRIL));
export const leerCodigo = (dir: number) => ({ oct: dir % 8, carril: Math.floor(dir / 8) - 1 - CARRILES });
/** Los códigos que pueden ser la misma calle, del más al menos probable: el límite entre dos direcciones o carriles. */
export function codigosCerca(dir: number): number[] {
  const { oct, carril } = leerCodigo(dir);
  const octs = [oct, (oct + 1) % 8, (oct + 7) % 8];
  return [carril, carril + 1, carril - 1].flatMap((c) => (Math.abs(c) <= CARRILES ? octs.map((o) => codigo(o, c)) : []));
}

export interface DatoFlujo {
  i: number; // cuadro
  j: number;
  dir: number; // dirección y carril (ver `codigo`)
  t: number; // ms, redondeado a 5 min
  vel: number; // m/s, contando lo que estuviste detenido
}

const REDONDEO = 5 * 60000;
const PRIVADO = 500; // m que no se cuentan al empezar y al terminar
const HUECO = 10000; // ms sin GPS: se descarta el cuadro
const QUIETO = 5 * 60000; // ms sin moverte: terminó el viaje
const V_COCHE = 8; // m/s: a esto no se llega caminando
const VIGENCIA_COCHE = 10 * 60000;

/** Recibe el GPS y devuelve los cuadros ya cruzados que se pueden compartir. */
export class MedidorFlujo {
  private previa: Muestra | null = null;
  private cruce: { cuadro: [number, number]; ini: Muestra; metros: number } | null = null;
  private retenidos: { en: number; dato: DatoFlujo }[] = [];
  private recorrido = 0; // m de este viaje
  private quieto: Muestra | null = null; // desde dónde y cuándo no te has movido
  private ultimoRapido = 0;

  private nuevoViaje() {
    this.cruce = null;
    this.retenidos = []; // los últimos 500 m nunca salen del teléfono
    this.recorrido = 0;
  }

  procesar(m: Muestra): DatoFlujo[] {
    const a = this.previa;
    this.previa = m;
    if (!a || m.t <= a.t) {
      this.quieto ??= m;
      return [];
    }
    const dt = m.t - a.t;
    const d = distancia(a, m);
    if (!this.quieto || distancia(this.quieto, m) > 25) this.quieto = m;
    if (dt > QUIETO || m.t - this.quieto.t > QUIETO) {
      this.nuevoViaje();
      return [];
    }
    const v = m.velocidad != null && m.velocidad >= 0 ? m.velocidad : d / (dt / 1000);
    if (dt > HUECO || d / (dt / 1000) > 60) {
      this.cruce = null;
      this.recorrido += d;
      return [];
    }
    if (v >= V_COCHE) this.ultimoRapido = m.t;
    const avance = v > 1 ? d : 0; // detenido, el GPS "baila" y sumaría metros
    this.recorrido += avance;

    const cuadro = cuadroDe(m);
    const c = this.cruce;
    if (!c) this.cruce = { cuadro, ini: m, metros: 0 };
    else {
      c.metros += avance;
      if (c.cuadro[0] !== cuadro[0] || c.cuadro[1] !== cuadro[1]) {
        const dato = this.terminar(c, m);
        if (dato) this.retenidos.push({ en: this.recorrido, dato });
        this.cruce = { cuadro, ini: m, metros: 0 };
      }
    }
    const listos = this.retenidos.filter((x) => x.en <= this.recorrido - PRIVADO);
    if (!listos.length) return [];
    this.retenidos = this.retenidos.filter((x) => x.en > this.recorrido - PRIVADO);
    return listos.filter((x) => x.en >= PRIVADO).map((x) => x.dato);
  }

  private terminar(c: NonNullable<MedidorFlujo['cruce']>, fin: Muestra): DatoFlujo | null {
    const recto = distancia(c.ini, fin);
    const seg = (fin.t - c.ini.t) / 1000;
    // Solo cuadros cruzados de lado a lado (no una esquina ni una vuelta) y en coche
    if (recto < 60 || c.metros > recto * 1.4 || seg < 3 || seg > 400) return null;
    if (fin.t - this.ultimoRapido > VIGENCIA_COCHE) return null;
    const [i, j] = c.cuadro;
    return {
      i,
      j,
      dir: codigoEn(i, j, c.ini, rumbo(c.ini, fin)),
      t: Math.floor(fin.t / REDONDEO) * REDONDEO,
      vel: Math.round((recto / seg) * 10) / 10,
    };
  }
}

// ---------- Lo medido, por hora ----------

/** Tipo de día y hora: "H8" (hábil a las 8), "S14", "D11". El tráfico se parece dentro de cada una. */
export function franja(d: Date): string {
  const dia = d.getDay();
  return `${dia === 0 ? 'D' : dia === 6 ? 'S' : 'H'}${d.getHours()}`;
}

/** vivo: de hace unos minutos; todos: lo habitual a esa hora según todos; tuyo: según tus viajes. */
export interface Medida {
  v: number; // m/s
  fuente: 'vivo' | 'todos' | 'tuyo';
}
export type BuscarFlujo = (i: number, j: number, dir: number, cuando: Date) => Medida | null;

// ---------- Una ruta con lo medido ----------

interface Pieza {
  a0: number;
  a1: number;
  i: number;
  j: number;
  dir: number;
}
const LARGO = 60; // m
const cachePiezas = new WeakMap<Linea, Pieza[]>();
export function piezasDe(linea: Linea): Pieza[] {
  let ps = cachePiezas.get(linea);
  if (ps) return ps;
  ps = [];
  for (let a0 = 0; a0 < linea.total; a0 += LARGO) {
    const a1 = Math.min(linea.total, a0 + LARGO);
    const p = puntoEn(linea, (a0 + a1) / 2);
    const [i, j] = cuadroDe(p);
    ps.push({ a0, a1, i, j, dir: codigoEn(i, j, p, rumboEn(linea, (a0 + a1) / 2)) });
  }
  cachePiezas.set(linea, ps);
  return ps;
}

export type Nivel = 'lento' | 'pesado';
export interface TramoLento {
  a0: number; // m sobre la ruta
  a1: number;
  nivel: Nivel;
}
export interface Estimacion {
  total: number; // s
  vivo: number; // parte de la ruta (0 a 1) con datos de este momento
  medido: number; // parte con algún dato medido (incluye lo de este momento)
  lentos: TramoLento[]; // solo donde se midió: lo estimado no se pinta
}

/**
 * Cuánto tarda una ruta: en cada pedazo, la velocidad medida si la hay; si no, la de calles libres con
 * el tráfico de siempre a la hora en que pasas por ahí.
 */
export function estimarRuta(
  ruta: { linea: Linea; duracion: number; velocidades: { hasta: number; v: number }[] },
  espera: number, // s en semáforos (lo medido ya la trae)
  salida: Date,
  ritmo: number,
  buscar: BuscarFlujo,
): Estimacion {
  const { linea, duracion, velocidades } = ruta;
  const piezas = piezasDe(linea);
  let k = 0;
  const libres = piezas.map((p) => {
    while (k < velocidades.length - 1 && velocidades[k].hasta < (p.a0 + p.a1) / 2) k++;
    return (p.a1 - p.a0) / Math.max(1, velocidades[k]?.v ?? linea.total / Math.max(1, duracion));
  });
  const suma = libres.reduce((x, y) => x + y, 0) || 1;
  const lentos: TramoLento[] = [];
  let total = 0;
  let vivo = 0;
  let medido = 0;
  piezas.forEach((p, n) => {
    const largo = p.a1 - p.a0;
    const libre = libres[n] * (duracion / suma) + (espera * largo) / linea.total;
    const cuando = new Date(salida.getTime() + total * 1000);
    const m = buscar(p.i, p.j, p.dir, cuando);
    if (!m) {
      total += libre * factorHora(cuando) * ritmo;
      return;
    }
    const seg = largo / Math.max(0.5, m.v);
    total += seg;
    medido += largo;
    if (m.fuente === 'vivo') vivo += largo;
    const veces = seg / libre;
    const nivel: Nivel | null = veces >= 2.6 ? 'pesado' : veces >= 1.6 ? 'lento' : null;
    if (!nivel) return;
    const ultimo = lentos[lentos.length - 1];
    if (ultimo && ultimo.nivel === nivel && p.a0 - ultimo.a1 < 1) ultimo.a1 = p.a1;
    else lentos.push({ a0: p.a0, a1: p.a1, nivel });
  });
  const largo = linea.total || 1;
  return { total, vivo: vivo / largo, medido: medido / largo, lentos };
}

/** Puntos de un tramo de la ruta (para dibujarlo). */
export function puntosDeTramo(linea: Linea, a0: number, a1: number): Punto[] {
  return [puntoEn(linea, a0), ...linea.puntos.filter((_, n) => linea.acumulada[n] > a0 && linea.acumulada[n] < a1), puntoEn(linea, a1)];
}
