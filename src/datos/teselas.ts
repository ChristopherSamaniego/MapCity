// El trazo de las calles, sacado del mismo mapa que usa la app (mosaicos vectoriales de OpenFreeMap: gratis,
// sin llave, datos de OpenStreetMap). Solo se baja el de los pedazos de ciudad donde hay tráfico medido.

import { type Calle, CLASES, type Mosaico, prepararCalles } from '../motor/calles';

export const ZOOM = 14; // el más detallado que existe: trae todas las calles
const N = 2 ** ZOOM;
const MAX = 30; // mosaicos que se recuerdan

const lonDe = (x: number) => (x / N) * 360 - 180;
const latDe = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / N))) * 180) / Math.PI;
export const mosaicoDe = (lat: number, lon: number): [number, number] => {
  const r = (lat * Math.PI) / 180;
  return [
    Math.floor(((lon + 180) / 360) * N),
    Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * N),
  ];
};

// ---------- Lectura del mosaico (protobuf, formato MVT) ----------

class Lector {
  constructor(
    private b: Uint8Array,
    public pos = 0,
    public fin = b.length,
  ) {}
  varint(): number {
    let r = 0;
    let s = 1;
    let x: number;
    do {
      x = this.b[this.pos++];
      r += (x & 0x7f) * s;
      s *= 128;
    } while (x & 0x80);
    return r;
  }
  /** Recorre los campos; `f` devuelve true si ya lo leyó. */
  campos(f: (campo: number, tipo: number) => boolean) {
    while (this.pos < this.fin) {
      const k = this.varint();
      const tipo = k & 7;
      if (f(Math.floor(k / 8), tipo)) continue;
      if (tipo === 0) this.varint();
      else if (tipo === 1) this.pos += 8;
      else if (tipo === 5) this.pos += 4;
      else {
        const n = this.varint(); // aparte: leerlo mueve la posición
        this.pos += n;
      }
    }
  }
  sub(): Lector {
    const n = this.varint();
    const l = new Lector(this.b, this.pos, this.pos + n);
    this.pos += n;
    return l;
  }
  /** Texto sin acentos (lo que se lee aquí son claves: class, oneway...). */
  ascii(): string {
    const l = this.sub();
    let s = '';
    while (l.pos < l.fin) s += String.fromCharCode(this.b[l.pos++]);
    return s;
  }
}
const zigzag = (n: number) => (n % 2 ? -(n + 1) / 2 : n / 2);

function valor(l: Lector): string | number {
  let v: string | number = 0;
  l.campos((c, t) => {
    if (c === 1) v = l.ascii();
    else if (c === 6) v = zigzag(l.varint());
    else if (t === 0) {
      const n = l.varint();
      v = n > 2 ** 62 ? -1 : n;
    } else return false;
    return true;
  });
  return v;
}

/** Calles de un mosaico: su trazo, su tipo y su sentido. */
export function leerCalles(bytes: Uint8Array, x: number, y: number): Calle[] {
  const calles: Calle[] = [];
  const todo = new Lector(bytes);
  todo.campos((c) => {
    if (c !== 3) return false;
    const capa = todo.sub();
    let nombre = '';
    let extension = 4096;
    const claves: string[] = [];
    const valores: (string | number)[] = [];
    const crudos: Lector[] = [];
    capa.campos((k) => {
      if (k === 1) {
        nombre = capa.ascii();
        if (nombre !== 'transportation') capa.pos = capa.fin; // lo demás no interesa
      } else if (k === 2) crudos.push(capa.sub());
      else if (k === 3) claves.push(capa.ascii());
      else if (k === 4) valores.push(valor(capa.sub()));
      else if (k === 5) extension = capa.varint();
      else return false;
      return true;
    });
    if (nombre !== 'transportation') return true;
    const [iClase, iSentido, iTunel] = ['class', 'oneway', 'brunnel'].map((n) => claves.indexOf(n));
    for (const f of crudos) {
      let clase = '';
      let sentido = 0;
      let tunel = false;
      let tipo = 0;
      let trazo: Lector | null = null;
      f.campos((k) => {
        if (k === 2) {
          const l = f.sub();
          while (l.pos < l.fin) {
            const a = l.varint();
            const v = valores[l.varint()];
            if (a === iClase) clase = String(v);
            else if (a === iSentido) sentido = Number(v);
            else if (a === iTunel) tunel = v === 'tunnel';
          }
        } else if (k === 3) tipo = f.varint();
        else if (k === 4) trazo = f.sub();
        else return false;
        return true;
      });
      if (tipo !== 2 || !trazo || tunel || !(clase in CLASES)) continue; // el mapa no dibuja los túneles
      const g: Lector = trazo;
      let px = 0;
      let py = 0;
      let puntos: Calle['puntos'] = [];
      const guardar = () => puntos.length > 1 && calles.push({ clase, sentido, puntos });
      while (g.pos < g.fin) {
        const orden = g.varint();
        for (let n = orden >> 3; n > 0; n--) {
          px += zigzag(g.varint());
          py += zigzag(g.varint());
          if ((orden & 7) === 1) {
            guardar();
            puntos = [];
          }
          puntos.push({ latitude: latDe(y + py / extension), longitude: lonDe(x + px / extension) });
        }
      }
      guardar();
    }
    return true;
  });
  return calles;
}

// ---------- Descarga ----------

let plantilla: Promise<string> | null = null;
const direccion = () =>
  (plantilla ??= fetch('https://tiles.openfreemap.org/planet')
    .then((r) => r.json())
    .then((j: { tiles: string[] }) => j.tiles[0])
    .catch((e) => {
      plantilla = null;
      throw e;
    }));

const memoria = new Map<string, Promise<Mosaico | null>>();
/** Las calles de un mosaico, ya cortadas en pedazos. null si no hay internet (se reintenta después). */
export function callesDe(x: number, y: number): Promise<Mosaico | null> {
  const k = `${x}/${y}`;
  const ya = memoria.get(k);
  if (ya) {
    memoria.delete(k); // al volver a entrar queda como el más reciente
    memoria.set(k, ya);
    return ya;
  }
  const caja = { norte: latDe(y), sur: latDe(y + 1), oeste: lonDe(x), este: lonDe(x + 1) };
  const p = direccion()
    .then((u) => fetch(u.replace('{z}', String(ZOOM)).replace('{x}', String(x)).replace('{y}', String(y))))
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.arrayBuffer();
    })
    .then((b) => prepararCalles(leerCalles(new Uint8Array(b), x, y), caja))
    .catch(() => {
      memoria.delete(k);
      return null;
    });
  memoria.set(k, p);
  while (memoria.size > MAX) memoria.delete(memoria.keys().next().value!);
  return p;
}
