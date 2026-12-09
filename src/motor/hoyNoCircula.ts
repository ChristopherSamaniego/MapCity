// Programa Hoy No Circula (CDMX y municipios conurbados del Edomex).
// Días normales:
// - Holograma 00, 0 y exentos (eléctricos/híbridos): circulan diario.
// - Holograma 1 y 2: un día entre semana según el último dígito de la placa.
// - Sábados: holograma 2 no circula ninguno; holograma 1, impares el 1.º y 3.º y pares el 2.º y 4.º.
// - Horario de la restricción: 5:00 a 22:00. Domingos circulan todos.
// En CONTINGENCIA AMBIENTAL (Doble Hoy No Circula) la CAMe publica en su boletín qué hologramas y
// terminaciones no circulan cada día (ver src/datos/contingencia.ts). Esa lista sustituye a la normal.

import { Contingencia, fechaClave, horasRestriccion, restringidoPorContingencia } from '../datos/contingencia';

export type Holograma = '00' | '0' | '1' | '2' | 'exento';

export interface Auto {
  digito: number | null; // último dígito numérico de la placa
  holograma: Holograma | null;
}

const ENTRE_SEMANA: Record<number, number[]> = {
  1: [5, 6], // lunes · engomado amarillo
  2: [7, 8], // martes · rosa
  3: [3, 4], // miércoles · rojo
  4: [1, 2], // jueves · verde
  5: [9, 0], // viernes · azul
};
const DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** ¿Hay restricción normal para este auto el día de `fecha` (sin contar la hora)? */
export function noCirculaElDia(auto: Auto, fecha: Date): boolean {
  if (auto.digito == null || !auto.holograma) return false;
  if (auto.holograma === '00' || auto.holograma === '0' || auto.holograma === 'exento') return false;
  const d = fecha.getDay();
  if (d === 0) return false;
  if (d >= 1 && d <= 5) return ENTRE_SEMANA[d].includes(auto.digito);
  // Sábado
  if (auto.holograma === '2') return true;
  const n = Math.ceil(fecha.getDate() / 7); // 1.º, 2.º… sábado del mes
  if (n === 5) return false;
  const impar = auto.digito % 2 === 1;
  return impar ? n === 1 || n === 3 : n === 2 || n === 4;
}

export interface EstadoHNC {
  configurado: boolean;
  restringidoAhora: boolean;
  hoy: boolean; // hoy no circula (en el horario)
  texto: string;
  contingencia: boolean; // hay contingencia ambiental activa
  porContingencia: boolean; // la restricción de hoy viene de la contingencia
  mananaNoCircula: boolean; // mañana no circula por contingencia (boletín de las 20:00)
}

const manana = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);

export function estadoHoyNoCircula(auto: Auto, ahora = new Date(), conting?: Contingencia | null): EstadoHNC {
  const activa = !!conting?.activa;
  const base = {
    contingencia: activa,
    porContingencia: false,
    mananaNoCircula: false,
  };
  if (auto.digito == null || !auto.holograma)
    return {
      ...base,
      configurado: false,
      restringidoAhora: false,
      hoy: false,
      texto: activa
        ? 'Hay contingencia ambiental: configura tu placa para saber si circulas'
        : 'Configura tu placa para saber si circulas',
    };
  const { digito, holograma } = auto;
  const h = ahora.getHours();

  // Restricciones del boletín (hoy y mañana), si las hay
  const rHoy = conting?.restricciones[fechaClave(ahora)];
  const rManana = conting?.restricciones[fechaClave(manana(ahora))];
  base.mananaNoCircula = !!rManana && restringidoPorContingencia(digito, holograma, rManana);
  const extraManana = base.mananaNoCircula ? ' · mañana NO circulas por contingencia' : '';

  if (rHoy) {
    const hoy = restringidoPorContingencia(digito, holograma, rHoy);
    const [ini, fin] = horasRestriccion(rHoy);
    const c = { ...base, configurado: true, hoy, porContingencia: hoy };
    if (hoy && h >= ini && h < fin)
      return {
        ...c,
        restringidoAhora: true,
        texto: `Contingencia: hoy NO circulas hasta las ${fin}:00`,
      };
    if (hoy && h < ini)
      return {
        ...c,
        restringidoAhora: false,
        texto: `Contingencia: hoy no circulas de ${ini}:00 a ${fin}:00`,
      };
    if (hoy)
      return {
        ...c,
        restringidoAhora: false,
        texto: `Ya circulas: la restricción terminó a las ${fin}:00${extraManana}`,
      };
    return {
      ...c,
      restringidoAhora: false,
      texto: `Hay contingencia, pero hoy sí circulas${extraManana}`,
    };
  }

  // Contingencia activa sin lista para hoy (aún no se lee el boletín): el holograma 2 nunca circula en Fase I
  if (activa && holograma === '2' && h >= 5 && h < 22)
    return {
      ...base,
      configurado: true,
      restringidoAhora: true,
      hoy: true,
      porContingencia: true,
      texto: 'Contingencia: con holograma 2 no circulas hoy',
    };

  const hoy = noCirculaElDia(auto, ahora);
  const c = { ...base, configurado: true, hoy };
  const aviso = activa ? ' · hay contingencia: revisa el boletín' : '';
  const enHorario = h >= 5 && h < 22;
  if (hoy && enHorario)
    return {
      ...c,
      restringidoAhora: true,
      texto: 'Hoy NO circulas hasta las 22:00',
    };
  if (hoy && h < 5)
    return {
      ...c,
      restringidoAhora: false,
      texto: 'Hoy no circulas de 5:00 a 22:00',
    };
  if (hoy)
    return {
      ...c,
      restringidoAhora: false,
      texto: `Ya circulas: la restricción de hoy terminó a las 22:00${extraManana}`,
    };
  if (base.mananaNoCircula)
    return {
      ...c,
      restringidoAhora: false,
      texto: `Hoy sí circulas${extraManana}`,
    };
  // Próximo día sin circular
  for (let i = 1; i <= 14; i++) {
    const f = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + i);
    if (noCirculaElDia(auto, f)) {
      const cuando = i === 1 ? 'mañana' : `el ${DIA[f.getDay()]} ${f.getDate()}`;
      return {
        ...c,
        restringidoAhora: false,
        texto: `Hoy sí circulas · no circulas ${cuando}${aviso}`,
      };
    }
  }
  return { ...c, restringidoAhora: false, texto: `Hoy sí circulas${aviso}` };
}

const hhmm = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;

/**
 * ¿El viaje choca con el Hoy No Circula? Revisa la hora de salida y la de llegada (p. ej. sales a las
 * 4:40 y llegas a las 5:20, cuando ya empezó la restricción). null si no hay problema o no hay placa.
 */
export function hncEnViaje(auto: Auto, salida: Date, llegada: Date, conting?: Contingencia | null): string | null {
  const s = estadoHoyNoCircula(auto, salida, conting);
  if (!s.configurado) return null;
  if (s.restringidoAhora)
    return s.porContingencia
      ? '⛔ Contingencia: según tu placa hoy no circulas (multa y corralón)'
      : '⛔ Hoy no circulas según tu placa (multa y corralón)';
  const l = estadoHoyNoCircula(auto, llegada, conting);
  if (l.restringidoAhora) return `⛔ Llegarías a las ${hhmm(llegada)}, ya en horario en que no circulas`;
  return null;
}

/** Por qué no circula ese día (o null si sí circula). */
export function motivoNoCircula(auto: Auto, fecha: Date, conting: Contingencia | null): 'normal' | 'contingencia' | null {
  if (auto.digito == null || !auto.holograma) return null;
  // La lista del boletín sustituye a la regla normal (igual que en estadoHoyNoCircula)
  const r = conting?.restricciones[fechaClave(fecha)];
  if (r) return restringidoPorContingencia(auto.digito, auto.holograma, r) ? 'contingencia' : null;
  return noCirculaElDia(auto, fecha) ? 'normal' : null;
}
