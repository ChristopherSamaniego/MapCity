// Lector mínimo de .zip (directorio central + deflate), sin dependencias.
import { inflateRawSync } from 'node:zlib';

/** Devuelve [{ nombre, datos: Buffer }] de todos los archivos del zip. */
export function leerZip(buf) {
  let fin = buf.length - 22;
  while (fin >= 0 && buf.readUInt32LE(fin) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error('No es un zip válido');
  const total = buf.readUInt16LE(fin + 10);
  let o = buf.readUInt32LE(fin + 16);
  const archivos = [];
  for (let i = 0; i < total; i++) {
    const metodo = buf.readUInt16LE(o + 10);
    const comprimido = buf.readUInt32LE(o + 20);
    const largoNombre = buf.readUInt16LE(o + 28);
    const largoExtra = buf.readUInt16LE(o + 30);
    const largoComent = buf.readUInt16LE(o + 32);
    const local = buf.readUInt32LE(o + 42);
    const nombre = buf.toString('utf8', o + 46, o + 46 + largoNombre);
    const ini = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const crudo = buf.subarray(ini, ini + comprimido);
    if (!nombre.endsWith('/')) archivos.push({ nombre, datos: metodo === 8 ? inflateRawSync(crudo) : crudo });
    o += 46 + largoNombre + largoExtra + largoComent;
  }
  return archivos;
}
