// Mantenimiento por kilómetros: la app suma lo que manejas y avisa cuándo toca cada servicio.

export const SERVICIOS = [
  { id: 'aceite', nombre: 'Cambio de aceite', auto: 10000, moto: 4000 },
  { id: 'llantas', nombre: 'Revisión de llantas', auto: 10000, moto: 6000 },
  { id: 'afinacion', nombre: 'Afinación', auto: 20000, moto: 8000 },
  { id: 'frenos', nombre: 'Revisión de frenos', auto: 20000, moto: 10000 },
] as const;
export type IdServicio = (typeof SERVICIOS)[number]['id'];

export interface Mantenimiento {
  km: number; // kilometraje: el de tu tablero si lo pusiste; si no, lo que ha medido la app
  tablero: boolean; // ya pusiste el de tu tablero
  servicios: Partial<Record<IdServicio, { cada: number; desde: number }>>; // desde: km del último
  seguro: string | null; // cuándo vence la póliza (AAAA-MM-DD)
}
export const MANTENIMIENTO_INICIAL: Mantenimiento = { km: 0, tablero: false, servicios: {}, seguro: null };

const AVISO_KM = 500;
const AVISO_SEGURO = 15; // días

/** Km que faltan para el servicio (negativo si ya se pasó), o null si no lo llevas. */
export function faltan(m: Mantenimiento, id: IdServicio): number | null {
  const s = m.servicios[id];
  return s ? Math.round(s.desde + s.cada - m.km) : null;
}

/** El kilometraje del tablero. La primera vez, lo ya registrado se recorre con él; después es una corrección. */
export function conTablero(m: Mantenimiento, km: number): Mantenimiento {
  const corre = m.tablero ? 0 : km - m.km;
  const servicios: Mantenimiento['servicios'] = {};
  for (const s of SERVICIOS) {
    const x = m.servicios[s.id];
    if (x) servicios[s.id] = { ...x, desde: x.desde + corre };
  }
  return { ...m, km, tablero: true, servicios };
}

/** "15/03/2027" → "2027-03-15", o null si no es una fecha. */
export function leerFecha(texto: string): string | null {
  const x = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto.trim());
  if (!x) return null;
  const [d, m, a] = [Number(x[1]), Number(x[2]), Number(x[3])];
  const f = new Date(a, m - 1, d);
  if (f.getDate() !== d || f.getMonth() !== m - 1) return null;
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
export const escribirFecha = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '');
export const fechaLocal = (iso: string, hora = 0) => {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d, hora);
};

const num = (n: number) => Math.round(n).toLocaleString('es-MX');

/** Lo que toca hacer pronto, para el panel de inicio. */
export function pendientesAuto(m: Mantenimiento, hoy = new Date()): { texto: string; urgente: boolean }[] {
  const out: { texto: string; urgente: boolean }[] = [];
  for (const s of SERVICIOS) {
    const f = faltan(m, s.id);
    if (f == null || f > AVISO_KM) continue;
    out.push({ texto: f > 0 ? `${s.nombre}: faltan ${num(f)} km` : `Ya toca: ${s.nombre.toLowerCase()}`, urgente: f <= 0 });
  }
  if (m.seguro) {
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    const dias = Math.round((fechaLocal(m.seguro).getTime() - inicio.getTime()) / 86400000);
    if (dias < 0) out.push({ texto: `Tu seguro venció el ${escribirFecha(m.seguro)}`, urgente: true });
    else if (dias <= AVISO_SEGURO)
      out.push({ texto: dias === 0 ? 'Tu seguro vence hoy' : `Tu seguro vence en ${dias} ${dias === 1 ? 'día' : 'días'}`, urgente: dias <= 3 });
  }
  return out;
}
