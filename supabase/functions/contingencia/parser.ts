// Lectura de los boletines de contingencia ambiental de la CAMe que publica aire.cdmx.gob.mx.
// Código puro (sin Deno ni Node) para poder probarlo fuera de la función.
//
// Formato de los boletines (2026):
//   "Boletín Núm. 58/2026 · Ciudad de México, a 7 de diciembre de 2026 · 20:00 horas
//    SE MANTIENE LA FASE I DE CONTINGENCIA AMBIENTAL ATMOSFÉRICA POR OZONO ..."
//   "Mañana martes 8 de diciembre, deberán suspender su circulación, en horario de las 5:00 a las 22:00 horas:
//    1. Los vehículos de uso particular con holograma de verificación 2.
//    2. Los vehículos de uso particular con holograma de verificación 1, terminación de placa 2, 4, 6, 7, 8 y 0.
//    3. Los vehículos de uso particular con holograma de verificación 0 y 00, engomado rosa, terminación de placa 7 u 8."
// Los de las 20:00 traen la lista para "Mañana", los de las 10:00 para "Hoy" y los de las 15:00 a veces solo
// dicen si continúa. Por eso se guarda el estado y se actualiza con cada boletín nuevo.

export type HologramaHNC = '00' | '0' | '1' | '2';
export type Reglas = Partial<Record<HologramaHNC, number[]>>; // terminaciones que NO circulan

export interface Restriccion {
  reglas: Reglas;
  engomado: string | null;
  horario: string; // "5:00 a 22:00"
}

export interface Boletin {
  numero: number;
  url: string;
  fecha: string | null; // AAAA-MM-DD del boletín
  hora: string | null;
  titulo: string;
  accion: 'activa' | 'mantiene' | 'suspende' | 'otro';
  fase: 'I' | 'II' | null;
  contaminante: string | null;
  restriccion: (Restriccion & { fecha: string }) | null;
}

export interface EstadoContingencia {
  activa: boolean;
  fase: 'I' | 'II' | null;
  contaminante: string | null;
  titulo: string | null;
  boletin: { numero: number; fecha: string | null; hora: string | null; url: string } | null;
  restricciones: Record<string, Restriccion>; // por fecha AAAA-MM-DD
  error?: string;
}

const MESES: Record<string, number> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};
const dos = (n: number) => String(n).padStart(2, '0');
const iso = (a: number, m: number, d: number) => `${a}-${dos(m)}-${dos(d)}`;

/** Fecha de hoy en la Ciudad de México (AAAA-MM-DD). */
export const hoyCdmx = (ahora = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(ahora);

/** Liga al boletín más reciente en la portada de aire.cdmx.gob.mx (o null si no hay contingencia publicada). */
export function leerPortada(html: string, base = 'https://www.aire.cdmx.gob.mx/') {
  const m = html.match(/(?:https?:\/\/www\.aire\.cdmx\.gob\.mx\/)?contingencias\/notas\/(comunicado(\d+)_\d+\.pdf)/i);
  if (!m) return null;
  const banner = html.match(/contingencias\/banners\/([^/'"]+)\/([^/'"]+)\/([^/'"]+)\/banner/i);
  return {
    url: `${base}contingencias/notas/${m[1]}`,
    numero: Number(m[2]),
    banner: banner ? `${banner[1]}/${banner[2]}/${banner[3]}`.toUpperCase() : null,
  };
}

function digitos(texto: string): number[] {
  return [...new Set([...texto.matchAll(/\d/g)].map((d) => Number(d[0])))].sort((a, b) => a - b);
}

export function parsearBoletin(textoPdf: string, url: string, numero: number): Boletin {
  const t = textoPdf.replace(/\s+/g, ' ');
  const f = t.match(/a (\d{1,2}) de ([a-záéíóú]+) de (\d{4})/i);
  const anio = f ? Number(f[3]) : null;
  const mesBoletin = f ? MESES[f[2].toLowerCase()] : null;
  const fecha = f && mesBoletin ? iso(Number(f[3]), mesBoletin, Number(f[1])) : null;
  const hora = t.match(/(\d{1,2}:\d{2}) horas/)?.[1] ?? null;
  const titulo = (t.match(/\d{1,2}:\d{2} horas\s+(?:\d\s+)?(.+?)\s+Con fundamento/)?.[1] ?? '').trim();
  const T = titulo.toUpperCase();
  const accion: Boletin['accion'] = /SUSPENDE/.test(T)
    ? 'suspende'
    : /ACTIVA/.test(T)
      ? 'activa'
      : /MANTIENE|CONTIN[UÚ]A/.test(T)
        ? 'mantiene'
        : 'otro';
  const faseTxt = (T.match(/FASE (II|I)\b/) ?? t.match(/Fase (II|I)\b/))?.[1] ?? null;
  const fase = (faseTxt as 'I' | 'II' | null) ?? (accion === 'activa' || accion === 'mantiene' ? 'I' : null);
  const contaminante = /OZONO/.test(T) ? 'ozono' : /PART[IÍ]CULAS/.test(T) ? 'partículas' : null;

  // Restricciones a la circulación
  let restriccion: Boletin['restriccion'] = null;
  const r = t.match(/(Hoy|Mañana)\s+[a-záéíóú]+\s+(\d{1,2}) de ([a-záéíóú]+),?\s+deberán suspender su circulación,?([^:]*):/i);
  if (r && anio && mesBoletin) {
    const mes = MESES[r[3].toLowerCase()];
    const fechaR = iso(mes < mesBoletin ? anio + 1 : anio, mes, Number(r[2]));
    const horario = r[4].match(/(\d{1,2}:\d{2}) a las (\d{1,2}:\d{2})/);
    const inicio = (r.index ?? 0) + r[0].length;
    const fin = t.indexOf('Exenciones', inicio);
    const bloque = t.slice(inicio, fin > 0 ? fin : inicio + 3000);
    const reglas: Reglas = {};
    let engomado: string | null = null;
    // Cada inciso empieza con "N. Los…" / "N. Las…" (ojo: "…holograma 2." y "…placa 7 u 8." no son incisos)
    for (const item of bloque.split(/\s(?=\d{1,2}\.\s+[A-ZÁÉÍÓÚ])/)) {
      if (!/uso particular/i.test(item)) continue;
      const h = item.match(/holograma(?:s)? de verificación\s+((?:00|0|1|2)(?:\s*(?:,|y|o)\s*(?:00|0|1|2))*)/i);
      if (!h) continue;
      const hologramas = h[1].split(/\s*(?:,|y|o)\s*/).filter(Boolean) as HologramaHNC[];
      const term = item.match(/terminación de placa\s+([\d\s,yuóo]+)/i);
      const ds = term ? digitos(term[1]) : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
      engomado ??= item.match(/engomado ([a-záéíóú]+)/i)?.[1]?.toLowerCase() ?? null;
      for (const ho of hologramas) reglas[ho] = [...new Set([...(reglas[ho] ?? []), ...ds])].sort((a, b) => a - b);
    }
    if (Object.keys(reglas).length)
      restriccion = {
        fecha: fechaR,
        reglas,
        engomado,
        horario: horario ? `${horario[1]} a ${horario[2]}` : '5:00 a 22:00',
      };
  }
  return { numero, url, fecha, hora, titulo, accion, fase, contaminante, restriccion };
}

export const SIN_CONTINGENCIA: EstadoContingencia = {
  activa: false,
  fase: null,
  contaminante: null,
  titulo: null,
  boletin: null,
  restricciones: {},
};

/** Estado nuevo a partir del anterior y un boletín más reciente. */
export function aplicarBoletin(prev: EstadoContingencia | null, b: Boletin, hoy: string): EstadoContingencia {
  const base = prev ?? SIN_CONTINGENCIA;
  const boletin = { numero: b.numero, fecha: b.fecha, hora: b.hora, url: b.url };
  if (b.accion === 'suspende')
    return { activa: false, fase: null, contaminante: b.contaminante, titulo: b.titulo, boletin, restricciones: {} };
  if (b.accion === 'otro') return { ...base, boletin };
  // Se quedan solo las restricciones de hoy en adelante; las del nuevo boletín reemplazan a las de ese día
  const restricciones = Object.fromEntries(Object.entries(base.restricciones).filter(([fecha]) => fecha >= hoy));
  if (b.restriccion) {
    const { fecha, ...resto } = b.restriccion;
    restricciones[fecha] = resto;
  }
  return {
    activa: true,
    fase: b.fase ?? base.fase ?? 'I',
    contaminante: b.contaminante ?? base.contaminante,
    titulo: b.titulo,
    boletin,
    restricciones,
  };
}

/** Sin liga a un boletín en la portada: no hay contingencia. */
export const sinContingencia = (prev: EstadoContingencia | null): EstadoContingencia => ({
  ...SIN_CONTINGENCIA,
  boletin: prev?.boletin ?? null,
});
