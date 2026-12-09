// Lector de CSV con comillas (RFC 4180), sin dependencias.
export function filasCsv(texto) {
  const filas = [];
  let fila = [];
  let campo = '';
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') (campo += '"'), i++;
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ',') fila.push(campo), (campo = '');
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo);
      if (fila.some((x) => x.trim())) filas.push(fila);
      fila = [];
      campo = '';
    } else campo += c;
  }
  if (campo || fila.length) filas.push([...fila, campo]);
  return filas;
}

/** Convierte el CSV en objetos usando la primera fila como encabezados. */
export function objetosCsv(texto) {
  const [enc, ...filas] = filasCsv(texto.replace(/^\uFEFF/, ''));
  const claves = enc.map((h) => h.trim().toLowerCase());
  return filas.map((f) => Object.fromEntries(claves.map((k, i) => [k, f[i]])));
}
