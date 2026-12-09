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

export type Revision = 'confirmada' | 'revisando' | 'sinDato';

export interface TarjetaCircula {
  tono: 'verde' | 'ambar' | 'rojo' | 'neutro' | 'acento';
  signo: string; // '' = barra de "prohibido"
  titulo: string;
  detalle: string | null;
}

/** Mientras se leen tus ajustes. */
export const TARJETA_CARGANDO: TarjetaCircula = {
  tono: 'neutro',
  signo: '…',
  titulo: 'Revisando si hoy circulas…',
  detalle: null,
};

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Lo que dice la tarjeta "¿circulo hoy?". Nunca sale en verde ni en amarillo hasta confirmar si hay
 * contingencia: un "sí circulas" equivocado cuesta una multa. El "no circulas" sí sale de inmediato.
 */
export function tarjetaCircula(
  auto: Auto,
  hnc: EstadoHNC,
  conting: Contingencia | null,
  revision: Revision,
  ahora: Date,
  revisadoEn: number | null,
): TarjetaCircula {
  const activa = conting?.activa ? conting : null;
  const titulo = mayuscula(hnc.texto.replace(/^Contingencia:\s*/, ''));
  const lista = auto.holograma === 'exento' || revision === 'confirmada';
  const contingencia = activa
    ? [
        `Contingencia${activa.fase ? ` Fase ${activa.fase}` : ''}${activa.contaminante ? ` por ${activa.contaminante}` : ''}`,
        activa.boletin ? `boletín ${activa.boletin.numero}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : null;
  const hora = revisadoEn ? ` · revisado ${hhmm(new Date(revisadoEn))}` : '';

  if (!hnc.configurado)
    return { tono: 'acento', signo: '?', titulo: 'Configura tu placa', detalle: 'Para saber si hoy circulas' };
  if (hnc.restringidoAhora)
    return {
      tono: 'rojo',
      signo: '',
      titulo,
      detalle: lista ? (contingencia ?? `Hoy No Circula${hora}`) : 'Revisando si hay cambios…',
    };
  if (!lista)
    return revision === 'revisando'
      ? { tono: 'neutro', signo: '…', titulo: 'Revisando si hoy circulas…', detalle: 'Consultando si hay contingencia' }
      : {
          tono: 'neutro',
          signo: '!',
          titulo: 'No pude confirmar si hoy circulas',
          detalle: 'Falta saber si hay contingencia · toca para reintentar',
        };
  // Antes de las 5:00 de un día en que no circulas, todavía puedes pero ya casi no
  const pronto = hnc.hoy && ahora.getHours() < 12;
  return {
    tono: contingencia || pronto ? 'ambar' : 'verde',
    signo: contingencia || pronto ? '!' : '✓',
    titulo,
    detalle: contingencia ? `${contingencia}${hora}` : `Sin contingencia${hora}`,
  };
}

/** Lo último que se supo de la contingencia cuando se avisó. */
export interface Vista {
  activa: boolean;
  numero: number | null; // boletín
  t: number;
}

/**
 * ¿Hay algo nuevo que avisar de la contingencia? La `clave` evita repetir el aviso. El cambio de
 * "hay" a "ya no hay" (o al revés) se sabe comparando con lo visto antes.
 */
export function novedadCircula(
  auto: Auto,
  previa: Vista | null,
  conting: Contingencia,
  ahora: Date,
): { clave: string; titulo: string; cuerpo: string } | null {
  if (auto.digito == null || !auto.holograma) return null;
  const hoyK = fechaClave(ahora);
  const d = manana(ahora);
  const mananaK = fechaClave(d);
  const porque = `Contingencia${conting.fase ? ` Fase ${conting.fase}` : ''}${conting.contaminante ? ` por ${conting.contaminante}` : ''}`;

  if (conting.activa) {
    const rM = conting.restricciones[mananaK];
    const rH = conting.restricciones[hoyK];
    if (rM && restringidoPorContingencia(auto.digito, auto.holograma, rM))
      return {
        clave: `${mananaK}:contingencia`,
        titulo: 'Mañana no circulas: contingencia ambiental',
        cuerpo: `${porque}: tu auto no circula el ${DIA[d.getDay()]} de ${rM.horario}. Planea otro transporte.`,
      };
    if (rH && restringidoPorContingencia(auto.digito, auto.holograma, rH) && ahora.getHours() < horasRestriccion(rH)[1])
      return {
        clave: `${hoyK}:contingencia`,
        titulo: 'Hoy no circulas: contingencia ambiental',
        cuerpo: `${porque}: tu auto no circula hoy de ${rH.horario}.`,
      };
    if (auto.holograma === 'exento') return null;
    if (rM)
      return {
        clave: `${mananaK}:si`,
        titulo: 'Mañana sí circulas',
        cuerpo: `Sigue la contingencia${conting.contaminante ? ` por ${conting.contaminante}` : ''}, pero tu placa no está en la lista del ${DIA[d.getDay()]}.`,
      };
    if (previa && !previa.activa)
      return {
        clave: `activa:${conting.boletin?.numero ?? hoyK}`,
        titulo: 'Se activó la contingencia ambiental',
        cuerpo: `${porque}. La lista de quién no circula mañana suele salir a las 20:00: revísala en MapCity.`,
      };
    return null;
  }
  // Solo si se vio activa hace poco: abrir la app una semana después no es noticia
  if (previa?.activa && ahora.getTime() - previa.t < 36 * 3600e3 && auto.holograma !== 'exento')
    return {
      clave: `fin:${previa.numero ?? hoyK}`,
      titulo: 'Terminó la contingencia ambiental',
      cuerpo: noCirculaElDia(auto, d)
        ? `Mañana ${DIA[d.getDay()]} no circulas, pero por el Hoy No Circula de siempre.`
        : `Mañana ${DIA[d.getDay()]} sí circulas.`,
    };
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
