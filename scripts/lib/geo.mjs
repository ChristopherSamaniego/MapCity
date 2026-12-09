export const dist = (a, b) => {
  const dy = (a.lat - b.lat) * 111320;
  const dx = (a.lon - b.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
};

/** Índice por celdas para buscar vecinos rápido. */
export class Indice {
  constructor(tam = 0.0005) {
    this.tam = tam;
    this.m = new Map();
  }
  celda(p) {
    return [Math.floor(p.lat / this.tam), Math.floor(p.lon / this.tam)];
  }
  agregar(p) {
    const k = this.celda(p).join(':');
    if (!this.m.has(k)) this.m.set(k, []);
    this.m.get(k).push(p);
    return this;
  }
  cerca(p, radio) {
    const [i, j] = this.celda(p);
    const n = Math.ceil(radio / (this.tam * 111000)) || 1;
    const res = [];
    for (let a = i - n; a <= i + n; a++)
      for (let b = j - n; b <= j + n; b++) for (const q of this.m.get(`${a}:${b}`) ?? []) if (dist(p, q) < radio) res.push(q);
    return res;
  }
}

export const mediana = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
export const r6 = (x) => Math.round(x * 1e6) / 1e6;
