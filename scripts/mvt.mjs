// Decodificador mínimo de teselas vectoriales (Mapbox Vector Tile, protobuf) para puntos.
// Devuelve { capa: [{ lon, lat, props }] }. Sin dependencias.

function lector(buf) {
  let pos = 0;
  const varint = () => {
    let r = 0;
    let s = 0;
    let b;
    do {
      b = buf[pos++];
      r += (b & 0x7f) * 2 ** s;
      s += 7;
    } while (b & 0x80);
    return r;
  };
  return {
    fin: () => pos >= buf.length,
    pos: () => pos,
    varint,
    campo() {
      const k = varint();
      return [Math.floor(k / 8), k & 7];
    },
    bytes() {
      const n = varint();
      const sub = buf.subarray(pos, pos + n);
      pos += n;
      return sub;
    },
    saltar(t) {
      if (t === 0) varint();
      else if (t === 1) pos += 8;
      else if (t === 2) pos += varint();
      else if (t === 5) pos += 4;
      else throw new Error(`tipo protobuf ${t}`);
    },
    doble() {
      const v = Buffer.from(buf.buffer, buf.byteOffset + pos, 8).readDoubleLE(0);
      pos += 8;
      return v;
    },
    flotante() {
      const v = Buffer.from(buf.buffer, buf.byteOffset + pos, 4).readFloatLE(0);
      pos += 4;
      return v;
    },
  };
}

const zigzag = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);

function valor(buf) {
  const r = lector(buf);
  let v = null;
  while (!r.fin()) {
    const [c, t] = r.campo();
    if (c === 1) v = new TextDecoder().decode(r.bytes());
    else if (c === 2) v = r.flotante();
    else if (c === 3) v = r.doble();
    else if (c === 4 || c === 5) v = r.varint();
    else if (c === 6) v = zigzag(r.varint());
    else if (c === 7) v = !!r.varint();
    else r.saltar(t);
  }
  return v;
}

function capa(buf, z, x, y) {
  const r = lector(buf);
  let nombre = '';
  let extent = 4096;
  const claves = [];
  const valores = [];
  const crudos = [];
  while (!r.fin()) {
    const [c, t] = r.campo();
    if (c === 1) nombre = new TextDecoder().decode(r.bytes());
    else if (c === 2) crudos.push(r.bytes());
    else if (c === 3) claves.push(new TextDecoder().decode(r.bytes()));
    else if (c === 4) valores.push(valor(r.bytes()));
    else if (c === 5) extent = r.varint();
    else r.saltar(t);
  }
  const puntos = [];
  for (const f of crudos) {
    const fr = lector(f);
    let etiquetas = [];
    let tipo = 0;
    let geom = [];
    while (!fr.fin()) {
      const [c, t] = fr.campo();
      if (c === 2 || c === 4) {
        const b = fr.bytes();
        const lr = lector(b);
        const arr = [];
        while (!lr.fin()) arr.push(lr.varint());
        if (c === 2) etiquetas = arr;
        else geom = arr;
      } else if (c === 3) tipo = fr.varint();
      else fr.saltar(t);
    }
    if (tipo !== 1) continue; // solo puntos
    const props = {};
    for (let i = 0; i + 1 < etiquetas.length; i += 2) props[claves[etiquetas[i]]] = valores[etiquetas[i + 1]];
    let i = 0;
    let px = 0;
    let py = 0;
    while (i < geom.length) {
      const cmd = geom[i] & 7;
      const n = geom[i] >> 3;
      i++;
      for (let k = 0; k < n && cmd === 1; k++) {
        px += zigzag(geom[i++]);
        py += zigzag(geom[i++]);
        const tam = 2 ** z;
        const lon = ((x + px / extent) / tam) * 360 - 180;
        const yy = (y + py / extent) / tam;
        const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * yy))) * 180) / Math.PI;
        puntos.push({ lon, lat, props });
      }
    }
  }
  return [nombre, puntos];
}

export function decodificar(buf, z, x, y) {
  const r = lector(buf);
  const res = {};
  while (!r.fin()) {
    const [c, t] = r.campo();
    if (c === 3) {
      const [nombre, puntos] = capa(r.bytes(), z, x, y);
      res[nombre] = puntos;
    } else r.saltar(t);
  }
  return res;
}

export function tesela(lat, lon, z) {
  const x = Math.floor(((lon + 180) / 360) * 2 ** z);
  const r = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
  return [x, y];
}
