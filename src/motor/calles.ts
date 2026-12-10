// De "en este cuadro, hacia allá y por este carril, se avanza a tanto" a calles pintadas en el mapa.
//
// Cada calle se corta en pedazos de 30 m y cada medición se le pone a la calle de ese cuadro que va en la
// misma dirección y pasa por el mismo carril. Donde no hay una calle que cuadre bien, no se pinta nada.

import { ladoDe, CARRIL, cuadroDe, octante } from './flujo';
import { distancia, rumbo } from './geo';
import type { Punto } from './tipos';

/** Por tipo de calle: lo que se avanza con calle fluida (km/h, con semáforos y todo) y su ancho al acercarse (px). */
export const CLASES: Record<string, { libre: number; ancho: number }> = {
  motorway: { libre: 65, ancho: 12 },
  trunk: { libre: 50, ancho: 12 },
  primary: { libre: 36, ancho: 10 },
  secondary: { libre: 32, ancho: 10 },
  tertiary: { libre: 28, ancho: 8 },
  minor: { libre: 22, ancho: 6 },
  service: { libre: 16, ancho: 4 },
};
const PRINCIPALES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];

export interface Calle {
  clase: string;
  sentido: number; // 1 = solo en el orden de sus puntos, -1 = solo al revés, 0 = los dos
  puntos: Punto[];
}
interface Trozo {
  calle: CalleCortada;
  n: number; // cuál es, en orden
  i: number;
  j: number;
  grados: number; // rumbo en el orden de los puntos
  lado: number; // m del centro del cuadro (ver `ladoDe`), en el orden de los puntos
  dentro: boolean; // los mosaicos se enciman un poco: cada trozo se pinta en uno solo
}
interface CalleCortada extends Calle {
  trozos: Trozo[];
  cortes: Punto[][]; // los puntos de cada trozo
}
/** Las calles de un pedazo de ciudad, acomodadas por cuadro ("i,j"). */
export type Mosaico = Map<string, Trozo[]>;

const LARGO = 30; // m

function cortar(puntos: Punto[]): Punto[][] {
  const res: Punto[][] = [];
  let actual: Punto[] = [puntos[0]];
  let lleva = 0;
  for (let k = 1; k < puntos.length; k++) {
    let a = puntos[k - 1];
    const b = puntos[k];
    let d = distancia(a, b);
    while (lleva + d > LARGO) {
      const f = (LARGO - lleva) / d;
      const m = { latitude: a.latitude + (b.latitude - a.latitude) * f, longitude: a.longitude + (b.longitude - a.longitude) * f };
      actual.push(m);
      res.push(actual);
      actual = [m];
      a = m;
      d = distancia(a, b);
      lleva = 0;
    }
    if (d > 0.5) {
      actual.push(b);
      lleva += d;
    }
  }
  if (actual.length > 1) res.push(actual);
  return res;
}

export function prepararCalles(
  calles: Calle[],
  caja: { norte: number; sur: number; oeste: number; este: number },
): Mosaico {
  const m: Mosaico = new Map();
  for (const c of calles) {
    const cortada: CalleCortada = { ...c, trozos: [], cortes: cortar(c.puntos) };
    cortada.cortes.forEach((ps, n) => {
      const a = ps[0];
      const b = ps[ps.length - 1];
      const medio = { latitude: (a.latitude + b.latitude) / 2, longitude: (a.longitude + b.longitude) / 2 };
      const [i, j] = cuadroDe(medio);
      const grados = rumbo(a, b);
      const t: Trozo = {
        calle: cortada,
        n,
        i,
        j,
        grados,
        lado: ladoDe(i, j, medio, grados),
        dentro:
          medio.latitude <= caja.norte && medio.latitude > caja.sur && medio.longitude >= caja.oeste && medio.longitude < caja.este,
      };
      cortada.trozos.push(t);
      const k = `${i},${j}`;
      const lista = m.get(k);
      if (lista) lista.push(t);
      else m.set(k, [t]);
    });
  }
  return m;
}

export interface DatoCalle {
  oct: number;
  carril: number;
  v: number; // m/s
  vivo: boolean; // de este momento (si no, lo habitual a esta hora)
}
export type DatosCalles = Map<string, DatoCalle[]>; // por cuadro, "i,j"

export interface CallePintada {
  puntos: Punto[];
  color: string;
  ancho: number;
  desfase: number; // px a la derecha: en calles de doble sentido, cada uno por su lado
}

const TOLERANCIA = 28; // m entre por donde pasaron los coches y la calle
const PAREJAS = 8; // m: si dos calles quedan igual de cerca, se pintan las dos (p. ej. cuerpos de una avenida)
const SUAVE = 6; // trozos a cada lado que se promedian: un alto en un semáforo no es tráfico
const PUENTE = 4; // trozos sin dato que se rellenan entre dos con dato

const COLOR = {
  fluido: ['rgba(86,178,128,0.95)', 'rgba(86,178,128,0.5)'],
  lento: ['rgba(235,168,66,0.98)', 'rgba(235,168,66,0.6)'],
  pesado: ['rgba(230,78,70,1)', 'rgba(230,78,70,0.65)'],
} as const;

/** Las calles con tráfico medido, listas para dibujar. `todas` = también las chicas (con el mapa cerca). */
export function pintarCalles(mosaicos: Mosaico[], datos: DatosCalles, todas = true): CallePintada[] {
  interface Puesto {
    error: number;
    v: number;
    vivo: boolean;
  }
  const puestos = new Map<CalleCortada, [Map<number, Puesto>, Map<number, Puesto>]>(); // a favor y en contra del orden
  for (const [k, medidas] of datos) {
    const trozos = mosaicos.flatMap((m) => m.get(k) ?? []);
    if (!trozos.length) continue;
    for (const d of medidas) {
      let mejor = Infinity;
      const cerca: { t: Trozo; contra: 0 | 1; error: number }[] = [];
      for (const t of trozos)
        for (const contra of [0, 1] as const) {
          if (contra ? t.calle.sentido === 1 : t.calle.sentido === -1) continue;
          const o = octante((t.grados + contra * 180) % 360);
          const salto = Math.min((o - d.oct + 8) % 8, (d.oct - o + 8) % 8);
          if (salto > 1) continue;
          const error =
            Math.abs((contra ? -t.lado : t.lado) - d.carril * CARRIL) + salto * 8 + (t.calle.clase === 'service' ? 12 : 0);
          if (error > TOLERANCIA) continue;
          cerca.push({ t, contra, error });
          mejor = Math.min(mejor, error);
        }
      for (const { t, contra, error } of cerca) {
        if (error > mejor + PAREJAS) continue;
        let par = puestos.get(t.calle);
        if (!par) puestos.set(t.calle, (par = [new Map(), new Map()]));
        const ya = par[contra].get(t.n);
        if (!ya || Number(d.vivo) > Number(ya.vivo) || (d.vivo === ya.vivo && error < ya.error))
          par[contra].set(t.n, { error, v: d.v, vivo: d.vivo });
      }
    }
  }

  const res: CallePintada[] = [];
  for (const [calle, par] of puestos) {
    if (!todas && !PRINCIPALES.includes(calle.clase)) continue;
    const { libre, ancho } = CLASES[calle.clase];
    const doble = calle.sentido === 0;
    ([0, 1] as const).forEach((contra) => {
      const xs = par[contra];
      if (!xs.size) return;
      const total = calle.cortes.length;
      const valores: (Puesto | null)[] = Array.from({ length: total }, (_, n) => xs.get(n) ?? null);
      // Huecos cortos entre dos trozos con dato
      for (let n = 0, ultimo = -1; n < total; n++) {
        if (!valores[n]) continue;
        if (ultimo >= 0 && n - ultimo > 1 && n - ultimo <= PUENTE + 1) for (let q = ultimo + 1; q < n; q++) valores[q] = valores[ultimo];
        ultimo = n;
      }
      const tono = valores.map((x, n) => {
        if (!x || !calle.trozos[n].dentro) return null;
        let suma = 0;
        let cuantos = 0;
        for (let q = Math.max(0, n - SUAVE); q <= Math.min(total - 1, n + SUAVE); q++)
          if (valores[q]) {
            suma += 1 / Math.max(0.3, valores[q]!.v);
            cuantos++;
          }
        const kmh = (cuantos / suma) * 3.6;
        const nivel = kmh >= libre * 0.6 ? 'fluido' : kmh >= libre * 0.35 ? 'lento' : 'pesado';
        return COLOR[nivel][x.vivo ? 0 : 1];
      });
      for (let n = 0; n < total; ) {
        const color = tono[n];
        let fin = n + 1;
        while (fin < total && tono[fin] === color) fin++;
        if (color) {
          const puntos = calle.cortes.slice(n, fin).flatMap((c, q) => (q ? c.slice(1) : c));
          res.push({
            puntos: contra ? puntos.reverse() : puntos,
            color,
            ancho: doble ? ancho * 0.6 : ancho,
            desfase: doble ? ancho * 0.45 : 0,
          });
        }
        n = fin;
      }
    });
  }
  return res;
}
