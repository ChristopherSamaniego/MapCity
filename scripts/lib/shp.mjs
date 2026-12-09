// Lector mínimo de shapefiles (puntos, polilíneas y polígonos) + su .dbf, y conversión UTM → WGS84.

/** Lee .dbf: arreglo de objetos con los atributos (texto recortado). */
export function leerDbf(dbf, codificacion = 'latin1') {
  const n = dbf.readUInt32LE(4);
  const largoEnc = dbf.readUInt16LE(8);
  const largoReg = dbf.readUInt16LE(10);
  const campos = [];
  for (let o = 32; dbf[o] !== 0x0d; o += 32)
    campos.push({ nombre: dbf.toString('latin1', o, o + 11).replace(/\0.*$/, ''), largo: dbf[o + 16] });
  const regs = [];
  for (let i = 0; i < n; i++) {
    let o = largoEnc + i * largoReg + 1;
    const r = {};
    for (const c of campos) {
      r[c.nombre] = dbf.toString(codificacion, o, o + c.largo).trim();
      o += c.largo;
    }
    regs.push(r);
  }
  return regs;
}

/** Lee .shp: por registro, lista de partes con puntos [x, y] (o una parte con un punto). */
export function leerShp(shp) {
  const geoms = [];
  for (let o = 100; o + 8 <= shp.length; ) {
    const largo = shp.readInt32BE(o + 4) * 2;
    const tipo = shp.readInt32LE(o + 8);
    if (tipo === 1 || tipo === 11 || tipo === 21) {
      geoms.push([[[shp.readDoubleLE(o + 12), shp.readDoubleLE(o + 20)]]]);
    } else if ([3, 5, 13, 15, 23, 25].includes(tipo)) {
      const nPartes = shp.readInt32LE(o + 44);
      const nPuntos = shp.readInt32LE(o + 48);
      const partes = [];
      for (let k = 0; k < nPartes; k++) partes.push(shp.readInt32LE(o + 52 + k * 4));
      const base = o + 52 + nPartes * 4;
      const pts = [];
      for (let k = 0; k < nPuntos; k++) pts.push([shp.readDoubleLE(base + k * 16), shp.readDoubleLE(base + k * 16 + 8)]);
      geoms.push(partes.map((ini, k) => pts.slice(ini, partes[k + 1] ?? nPuntos)));
    } else geoms.push([]);
    o += 8 + largo;
  }
  return geoms;
}

/** UTM (WGS84, hemisferio norte) → [lat, lon]. Fórmulas de Snyder. */
export function utmALatLon(x, y, zona = 14) {
  const a = 6378137;
  const f = 1 / 298.257223563;
  const e2 = f * (2 - f);
  const ep2 = e2 / (1 - e2);
  const k0 = 0.9996;
  const M = y / k0;
  const mu = M / (a * (1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu);
  const N1 = a / Math.sqrt(1 - e2 * Math.sin(phi1) ** 2);
  const T1 = Math.tan(phi1) ** 2;
  const C1 = ep2 * Math.cos(phi1) ** 2;
  const R1 = (a * (1 - e2)) / (1 - e2 * Math.sin(phi1) ** 2) ** 1.5;
  const D = (x - 500000) / (N1 * k0);
  const lat =
    phi1 -
    ((N1 * Math.tan(phi1)) / R1) *
      (D ** 2 / 2 - ((5 + 3 * T1 + 10 * C1 - 4 * C1 ** 2 - 9 * ep2) * D ** 4) / 24 +
        ((61 + 90 * T1 + 298 * C1 + 45 * T1 ** 2 - 252 * ep2 - 3 * C1 ** 2) * D ** 6) / 720);
  const lon =
    (D - ((1 + 2 * T1 + C1) * D ** 3) / 6 + ((5 - 2 * C1 + 28 * T1 - 3 * C1 ** 2 + 8 * ep2 + 24 * T1 ** 2) * D ** 5) / 120) /
    Math.cos(phi1);
  return [(lat * 180) / Math.PI, (zona * 6 - 183) + (lon * 180) / Math.PI];
}
