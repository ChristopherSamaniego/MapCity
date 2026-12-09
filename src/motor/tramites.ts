// Recordatorios del auto según la placa: verificación vehicular (CDMX y Edomex usan el mismo calendario
// por color de engomado) y pago de tenencia o refrendo (enero a marzo).

import { Auto } from './hoyNoCircula';

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

// Primer mes (0 = enero) del periodo del primer semestre según el último dígito; el del segundo
// semestre es 6 meses después. Cada periodo dura dos meses.
const INICIO: Record<number, number> = {
  5: 0, // amarillo: ene–feb y jul–ago
  6: 0,
  7: 1, // rosa: feb–mar y ago–sep
  8: 1,
  3: 2, // rojo: mar–abr y sep–oct
  4: 2,
  1: 3, // verde: abr–may y oct–nov
  2: 3,
  9: 4, // azul: may–jun y nov–dic
  0: 4,
};
export const ENGOMADO: Record<number, string> = {
  5: 'amarillo',
  6: 'amarillo',
  7: 'rosa',
  8: 'rosa',
  3: 'rojo',
  4: 'rojo',
  1: 'verde',
  2: 'verde',
  9: 'azul',
  0: 'azul',
};

export interface Recordatorio {
  texto: string;
  urgente: boolean; // vence este mes
}

const ultimoDia = (anio: number, mes: number) => new Date(anio, mes + 1, 0).getDate();

/** Periodos de verificación del año para ese dígito: [[mesInicio, mesFin], [mesInicio, mesFin]]. */
export function periodosVerificacion(digito: number): [number, number][] {
  const i = INICIO[digito];
  return [
    [i, i + 1],
    [i + 6, i + 7],
  ];
}

export function textoPeriodos(digito: number) {
  return periodosVerificacion(digito)
    .map(([a, b]) => `${MESES[a].slice(0, 3)}–${MESES[b].slice(0, 3)}`)
    .join(' y ');
}

export function recordatorios(auto: Auto, hoy = new Date()): Recordatorio[] {
  const out: Recordatorio[] = [];
  if (auto.digito == null) return out;
  const m = hoy.getMonth();
  const a = hoy.getFullYear();

  // Verificación: los exentos (eléctricos, híbridos) no verifican; el holograma 00 tampoco hasta que vence
  if (auto.holograma !== 'exento' && auto.holograma !== '00') {
    const periodos = periodosVerificacion(auto.digito);
    const actual = periodos.find(([ini, fin]) => m >= ini && m <= fin);
    if (actual) {
      const fin = actual[1];
      out.push({
        texto: `Periodo de verificación: si no has verificado, tienes hasta el ${ultimoDia(a, fin)} de ${MESES[fin]}`,
        urgente: m === fin,
      });
    } else {
      const siguiente = periodos.find(([ini]) => ini === (m + 1) % 12);
      if (siguiente)
        out.push({
          texto: `Verificas en ${MESES[siguiente[0]]} y ${MESES[siguiente[1]]} (engomado ${ENGOMADO[auto.digito]})`,
          urgente: false,
        });
    }
  }

  // Tenencia o refrendo: se paga de enero a marzo (con subsidio o sin recargos)
  if (m <= 2) out.push({ texto: 'Paga tenencia o refrendo antes del 31 de marzo', urgente: m === 2 });
  return out;
}
