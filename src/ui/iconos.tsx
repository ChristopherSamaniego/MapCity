// Íconos de trazo (SVG) en lugar de emojis: se ven igual en todos los teléfonos, siguen el color del
// tema y no compiten con el mapa. Los textos de los avisos siguen empezando con un emoji, que sirve
// de etiqueta interna: aquí se cambia por su ícono y se decide el nivel del aviso.

import { StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Maniobra } from '../nav/instrucciones';
import { Tema, useTema } from './tema';

// ---------- Formas ----------

const circulo = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const rect = (x: number, y: number, w: number, h: number, r = 0) =>
  r
    ? `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`
    : `M${x} ${y}h${w}v${h}h${-w}z`;

const NUBE = 'M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.5 3.5 0 0 0 7 18z';
const NUBE_ALTA = 'M7 14h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.5 3.5 0 0 0 7 14z';
const BOCINA = 'M4 9v6h4l5 4V5L8 9H4z';

const TRAZOS = {
  semaforo: [rect(8, 2, 8, 20, 3), circulo(12, 7, 1.6), circulo(12, 12, 1.6), circulo(12, 17, 1.6)],
  alerta: ['M12 3.5L2.5 20h19L12 3.5z', 'M12 10v4', 'M12 17v.01'],
  camara: [rect(3, 7, 18, 13, 2.5), 'M8 7l2-3h4l2 3', circulo(12, 13.5, 3.5)],
  tianguis: ['M3 9l2-5h14l2 5', 'M3 9h18', 'M5 9v11h14V9', 'M10 20v-6h4v6'],
  marcha: ['M3 10v4h3l9 5V5L6 10H3z', 'M18 9a4 4 0 0 1 0 6', 'M7 14l1 5h3l-1-4'],
  bache: ['M3 15.5c0-2 4-3.5 9-3.5s9 1.5 9 3.5-4 3.5-9 3.5-9-1.5-9-3.5z', 'M10 12l1-3 2 1.5 1-4.5'],
  coche: ['M5 11l2-5h10l2 5', rect(3, 11, 18, 6, 2), 'M6 17v2.5', 'M18 17v2.5', circulo(7.5, 14, 0.8), circulo(16.5, 14, 0.8)],
  moto: [circulo(5, 16, 3), circulo(19, 16, 3), 'M5 16l4-7h5l5 7', 'M14 9l-2-3h-2'],
  bici: [circulo(6, 16, 3.5), circulo(18, 16, 3.5), 'M6 16l4-8h5l3 8', 'M10 8l3 8', 'M14 5h2.5'],
  boleto: ['M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V7z', 'M14 8v2', 'M14 12v.01', 'M14 14v2'],
  gasolina: [rect(4, 3, 10, 18, 1.5), 'M4 10h10', 'M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3'],
  parking: [rect(4, 3, 16, 18, 3), 'M10 17V7h3a3 3 0 0 1 0 6h-3'],
  nube: [NUBE],
  lluvia: [NUBE_ALTA, 'M8 17l-1 3', 'M12 17l-1 3', 'M16 17l-1 3'],
  tormenta: [NUBE_ALTA, 'M13 15l-3 4h4l-2 4'],
  niebla: ['M4 8h16', 'M3 12h18', 'M5 16h14', 'M8 20h8'],
  sol: [
    circulo(12, 12, 4),
    'M12 2v2',
    'M12 20v2',
    'M2 12h2',
    'M20 12h2',
    'M4.9 4.9l1.4 1.4',
    'M17.7 17.7l1.4 1.4',
    'M4.9 19.1l1.4-1.4',
    'M17.7 6.3l1.4-1.4',
  ],
  luna: ['M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z'],
  prohibido: [circulo(12, 12, 9), 'M5.6 5.6l12.8 12.8'],
  baja: ['M12 4v15', 'M6 13l6 6 6-6'],
  tope: ['M2 18h20', 'M6 18a6 6 0 0 1 12 0'],
  robo: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z', 'M12 8v5', 'M12 16v.01'],
  calendario: [rect(3, 5, 18, 16, 2.5), 'M3 10h18', 'M8 3v4', 'M16 3v4'],
  brujula: [circulo(12, 12, 9), 'M15.5 8.5l-2 5-5 2 2-5 5-2z'],
  pin: ['M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z', circulo(12, 10, 2.5)],
  compartir: ['M12 3v12', 'M7 8l5-5 5 5', 'M5 13v6h14v-6'],
  reloj: [circulo(12, 12, 9), 'M12 7v5l3 2'],
  casa: ['M3 11l9-7 9 7', 'M5 9.5V20h14V9.5', 'M10 20v-6h4v6'],
  trabajo: [rect(3, 7, 18, 13, 2), 'M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2', 'M3 12h18'],
  historial: ['M4 12a8 8 0 1 0 2.3-5.6', 'M4 4v3.5h3.5', 'M12 8v4l3 2'],
  tarjeta: [rect(3, 6, 18, 13, 2.5), 'M3 10h18', 'M7 15h4'],
  trofeo: ['M8 4h8v5a4 4 0 0 1-8 0V4z', 'M8 6H5a3 3 0 0 0 3 4', 'M16 6h3a3 3 0 0 1-3 4', 'M12 13v4', 'M8 20h8', 'M10 17h4v3h-4z'],
  ajustes: ['M4 7h9', 'M19 7h1', circulo(16, 7, 2.5), 'M4 17h3', 'M13 17h7', circulo(10, 17, 2.5)],
  buscar: [circulo(11, 11, 6.5), 'M16 16l4.5 4.5'],
  cerrar: ['M6 6l12 12', 'M18 6L6 18'],
  voz: [BOCINA, 'M16 9a4 4 0 0 1 0 6', 'M18.5 6.5a7.5 7.5 0 0 1 0 11'],
  alertaVoz: [BOCINA, 'M17 8v5', 'M17 16v.01'],
  silencio: [BOCINA, 'M16 9.5l5 5', 'M21 9.5l-5 5'],
  cubo: ['M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z', 'M12 12l8-4.5', 'M12 12v9', 'M12 12L4 7.5'],
  listo: ['M5 12.5l4.5 4.5L19 7'],
  verificado: [circulo(12, 12, 9), 'M8 12.5l3 3L16.500 9.500'],
  trafico: ['M8 3L4 21', 'M16 3l4 18', 'M12 4v3', 'M12 10.500v3', 'M12 17v3'],
  info: [circulo(12, 12, 9), 'M12 11v6', 'M12 7.5v.01'],
  sos: ['M12 3l9 4v5c0 5-4 8-9 9-5-1-9-4-9-9V7l9-4z', 'M12 8v4', 'M10 10h4'],
  ubicar: ['M12 2.5l7 18-7-4-7 4 7-18z'],
  mas: ['M12 5v14', 'M5 12h14'],
  lapiz: ['M4 20l1-4L16.5 4.5l3 3L8 19l-4 1z', 'M14 7l3 3'],
  basura: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v5', 'M14 11v5'],
  llave: ['M20.5 7.5l-3.2 3.2-3-1-1-3 3.2-3.2a5.5 5.5 0 0 0-6.9 7.1L3.5 16.700a2.700 2.700 0 0 0 3.800 3.800l6.100-6.100a5.500 5.500 0 0 0 7.100-6.900z'],
  // Figuras para tus lugares
  estrella: ['M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2-5.6-3.2L6.4 20l1.3-6.2L3 9.5l6.3-.7L12 3z'],
  corazon: ['M12 20.5S3.5 15.5 3.5 9.2A4.4 4.4 0 0 1 12 7.5a4.4 4.4 0 0 1 8.5 1.7c0 6.3-8.5 11.3-8.5 11.3z'],
  persona: [circulo(12, 8, 4), 'M4 20.5a8 8 0 0 1 16 0'],
  escuela: ['M2 9.5L12 5l10 4.5L12 14 2 9.5z', 'M6 11.5V17c2 2 10 2 12 0v-5.5', 'M22 9.5V15'],
  gimnasio: ['M9 12h6', rect(5.5, 6.5, 3.5, 11, 1), rect(15, 6.5, 3.5, 11, 1), 'M2.5 10v4', 'M21.5 10v4'],
  compras: ['M2.5 4H5l2.2 11h10.3L20 7.5H5.8', circulo(8.5, 19, 1.5), circulo(16.5, 19, 1.5)],
  comida: ['M7 3v18', 'M4 3v5a3 3 0 0 0 6 0V3', 'M17 21v-7h-2.5V8c0-3 1-5 2.5-5v18'],
  cafe: ['M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z', 'M16 10.5h2a2.5 2.5 0 0 1 0 5h-2', 'M8 3v2.5', 'M12 3v2.5'],
  hospital: ['M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6v-6z'],
  mascota: [circulo(5.5, 11, 1.8), circulo(9.5, 6.5, 1.8), circulo(14.5, 6.5, 1.8), circulo(18.5, 11, 1.8), 'M12 11.5c-2.5 0-5 3-5 5.3 0 3 3 2.2 5 2.2s5 .8 5-2.2c0-2.3-2.5-5.3-5-5.3z'],
  avion: ['M10.5 13.5L2.5 11l1.5-1.5 8 .5 4.5-4.5c1-1 3-1.8 4-1s0 3-1 4L15 13l.5 8-1.5 1.5-2.5-8-4 4 .5 2.5-1.2 1-1.8-3.5L1.5 17l1-1.2 2.5.5 5.5-2.8z'],
  arbol: ['M12 3l6 8h-3l4 6H5l4-6H6l6-8z', 'M12 17v4.5'],
  // Maniobras
  recto: ['M12 20V5', 'M6 11l6-6 6 6'],
  derecha: ['M7 20v-7a5 5 0 0 1 5-5h7', 'M15 4l4 4-4 4'],
  izquierda: ['M17 20v-7a5 5 0 0 0-5-5H5', 'M9 4L5 8l4 4'],
  levDerecha: ['M9 20v-7l8-8', 'M11 5h6v6'],
  levIzquierda: ['M15 20v-7L7 5', 'M13 5H7v6'],
  cerradaDerecha: ['M8 4v8l8 7', 'M16 13v6h-6'],
  cerradaIzquierda: ['M16 4v8l-8 7', 'M8 13v6h6'],
  vueltaU: ['M16 20V10a4 4 0 0 0-8 0v7', 'M4 13l4 4 4-4'],
  glorieta: [circulo(12, 10, 4), 'M12 21v-7', 'M15 7l4-4', 'M15 3h4v4'],
  llegada: ['M6 21V4', 'M6 4h11l-2 4 2 4H6'],
} as const;

export type NombreIcono = keyof typeof TRAZOS;

/** Ícono de trazo. Toma el color del texto del tema si no se indica. */
export function Icono({
  nombre,
  tam = 18,
  color,
  grosor = 2,
  style,
}: {
  nombre: NombreIcono;
  tam?: number;
  color?: string;
  grosor?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTema();
  return (
    <View style={[{ width: tam, height: tam }, style]} pointerEvents="none">
      <Svg width={tam} height={tam} viewBox="0 0 24 24" fill="none">
        {TRAZOS[nombre].map((d, i) => (
          <Path
            key={i}
            d={d}
            stroke={color ?? t.texto}
            strokeWidth={grosor}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </Svg>
    </View>
  );
}

// ---------- Emoji de los avisos → ícono y nivel ----------

const EMOJI: [string, NombreIcono][] = [
  ['🚦', 'semaforo'],
  ['⚠️', 'alerta'],
  ['⚠', 'alerta'],
  ['📷', 'camara'],
  ['🛒', 'tianguis'],
  ['📢', 'marcha'],
  ['🕳️', 'bache'],
  ['🕳', 'bache'],
  ['🚗', 'coche'],
  ['🏍️', 'moto'],
  ['🚴', 'bici'],
  ['🎟️', 'boleto'],
  ['⛽', 'gasolina'],
  ['🅿️', 'parking'],
  ['🌧️', 'lluvia'],
  ['🌦️', 'lluvia'],
  ['⛈️', 'tormenta'],
  ['🌫️', 'niebla'],
  ['☁️', 'nube'],
  ['⛅', 'nube'],
  ['☀️', 'sol'],
  ['🌙', 'luna'],
  ['🚫', 'prohibido'],
  ['⬇️', 'baja'],
  ['🔶', 'tope'],
  ['🚨', 'robo'],
  ['🗓️', 'calendario'],
  ['🧭', 'brujula'],
  ['📍', 'pin'],
  ['📤', 'compartir'],
  ['🕒', 'reloj'],
  ['💳', 'tarjeta'],
  ['🏆', 'trofeo'],
];

/** Ícono que corresponde a un emoji (o null si no se conoce). */
export function iconoDeEmoji(emoji: string): NombreIcono | null {
  const limpio = emoji.trim();
  return EMOJI.find(([e]) => e === limpio)?.[1] ?? null;
}

/** Separa el emoji inicial de un texto: "🛒 Tianguis en 200 m" → { icono: 'tianguis', texto: 'Tianguis en 200 m' }. */
export function separarIcono(texto: string): { icono: NombreIcono | null; texto: string } {
  for (const [e, icono] of EMOJI) {
    if (texto.startsWith(e)) return { icono, texto: texto.slice(e.length).replace(/^[️\s]+/, '') };
  }
  return { icono: null, texto };
}

/** Quita el emoji inicial (para leer en voz alta o mostrar sin ícono). */
export const sinIcono = (texto: string) => separarIcono(texto).texto;

/**
 * Nivel de un aviso. Solo se muestra uno a la vez: gana el más grave.
 * peligro: cruces peligrosos, semáforo apagado, robos, no circulas;
 * precaucion: lo que pide bajar la velocidad (topes, baches, cámaras, encharcamientos, límite);
 * info: lo que conviene saber (tianguis, marchas, eventos).
 */
export type Nivel = 'peligro' | 'precaucion' | 'info';
const GRAVEDAD: Record<Nivel, number> = { peligro: 3, precaucion: 2, info: 1 };

export function nivelAviso(texto: string): Nivel {
  const i = separarIcono(texto).icono;
  if (i === 'alerta' || i === 'robo' || i === 'prohibido') return 'peligro';
  if (i === 'tope' || i === 'bache' || i === 'camara' || i === 'lluvia' || i === 'baja' || i === 'niebla')
    return 'precaucion';
  return 'info';
}

/** El aviso más importante: el más grave; a igual nivel, el primero (el más cercano). */
export function avisoPrincipal(avisos: string[]): string | null {
  let mejor: string | null = null;
  for (const a of avisos) if (!mejor || GRAVEDAD[nivelAviso(a)] > GRAVEDAD[nivelAviso(mejor)]) mejor = a;
  return mejor;
}

export function coloresNivel(t: Tema, nivel: Nivel) {
  if (nivel === 'peligro') return { fondo: t.rojoSuave, borde: t.rojo, texto: t.oscuro ? '#f4b5b0' : t.rojo, icono: t.rojo };
  if (nivel === 'precaucion')
    return { fondo: t.ambarSuave, borde: t.ambar, texto: t.oscuro ? '#f0cf98' : '#7a4a00', icono: t.ambar };
  return { fondo: t.fondoSuave, borde: t.borde, texto: t.texto, icono: t.morado };
}

/** Texto con su ícono al inicio (si empieza con un emoji conocido). */
export function TextoIcono({
  texto,
  style,
  color,
  tam = 16,
  lineas,
  icono: forzado,
}: {
  texto: string;
  style?: StyleProp<TextStyle>;
  color?: string;
  tam?: number;
  lineas?: number;
  icono?: NombreIcono;
}) {
  const t = useTema();
  const { icono, texto: limpio } = separarIcono(texto);
  const nombre = forzado ?? icono;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
      {nombre && <Icono nombre={nombre} tam={tam} color={color ?? t.textoSec} />}
      <Text style={[{ flexShrink: 1 }, style]} numberOfLines={lineas}>
        {limpio}
      </Text>
    </View>
  );
}

// ---------- Maniobras ----------

export function iconoDeManiobra(m: Pick<Maniobra, 'tipo' | 'modificador'>): NombreIcono {
  if (m.tipo === 'arrive') return 'llegada';
  if (m.tipo === 'parada') return 'gasolina';
  if (m.tipo === 'roundabout' || m.tipo === 'rotary' || m.tipo === 'roundabout turn') return 'glorieta';
  return iconoDeFlecha(m.modificador ?? 'straight');
}

/** Flecha de un carril o modificador de OSRM (left, slight right, uturn...). */
export function iconoDeFlecha(x: string): NombreIcono {
  switch (x) {
    case 'uturn':
      return 'vueltaU';
    case 'left':
      return 'izquierda';
    case 'right':
      return 'derecha';
    case 'sharp left':
      return 'cerradaIzquierda';
    case 'sharp right':
      return 'cerradaDerecha';
    case 'slight left':
    case 'merge_to_left':
      return 'levIzquierda';
    case 'slight right':
    case 'merge_to_right':
      return 'levDerecha';
    default:
      return 'recto';
  }
}
