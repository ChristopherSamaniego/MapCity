// "Quiero llegar a las 9": a qué hora salir para llegar a tiempo a un lugar.

export interface Horario {
  min: number; // a qué hora quieres estar ahí (minuto del día)
  dias: number[]; // 0 = domingo
  desde: string | null; // id del lugar del que sales; null = de donde estés
  margen: number; // min de anticipación
}

export const horarioValido = (h: unknown): h is Horario => {
  const x = h as Partial<Horario> | null | undefined;
  return (
    !!x &&
    Number.isInteger(x.min) &&
    x.min! >= 0 &&
    x.min! < 1440 &&
    Array.isArray(x.dias) &&
    Number.isFinite(x.margen) &&
    (x.desde === null || typeof x.desde === 'string')
  );
};

/** Solo lo de hoy (lluvia, marchas) cambia la salida si falta poco: no dice nada del viaje de pasado mañana. */
const CERCA = 2 * 3600e3;

/**
 * Próximas veces que hay que llegar. `dura`: segundos del viaje, que dependen de a qué hora y qué día
 * llegas (tráfico); `extra`: lo que se alarga hoy.
 */
export function proximas(
  h: Horario,
  dura: (llegada: Date) => number,
  extra: number,
  ahora: Date,
  dias = 14,
): { salida: Date; llegada: Date }[] {
  const out: { salida: Date; llegada: Date }[] = [];
  for (let i = 0; i <= dias; i++) {
    const llegada = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + i, Math.floor(h.min / 60), h.min % 60);
    if (!h.dias.includes(llegada.getDay()) || llegada <= ahora) continue;
    let salida = llegada.getTime() - dura(llegada) * 1000 - h.margen * 60000;
    if (salida - ahora.getTime() < CERCA) salida -= extra * 1000;
    out.push({ salida: new Date(salida), llegada });
  }
  return out;
}

export const horaCorta = (d: Date) => textoHora12(d.getHours() * 60 + d.getMinutes());
export const textoHora12 = (min: number) => {
  const h = Math.floor(min / 60);
  return `${h % 12 || 12}:${String(min % 60).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`;
};

const DIA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export function textoDias(dias: number[]): string {
  const s = [...new Set(dias)].sort().join('');
  if (s === '0123456') return 'todos los días';
  if (s === '12345') return 'lun a vie';
  if (s === '06') return 'sáb y dom';
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => dias.includes(d)).map((d) => DIA[d]).join(', ');
}
