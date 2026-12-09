// Tu coche en el mapa, con varios diseños y colores. Cada diseño es una lista de piezas (forma vista
// desde arriba + altura): con ellas se dibuja la vista plana (SVG, en ajustes y en el mapa 2D) y el
// coche en 3D sobre el mapa (cada pieza se levanta como un bloque). El coche se agranda a propósito
// para que se vea bien a cualquier zoom, como en las apps de navegación.

import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Ellipse, G, Path } from 'react-native-svg';

export type DisenoCoche = 'sedan' | 'deportivo' | 'camioneta' | 'vocho' | 'taxi' | 'moto' | 'flecha';

export const DISENOS: { id: DisenoCoche; nombre: string }[] = [
  { id: 'sedan', nombre: 'Sedán' },
  { id: 'deportivo', nombre: 'Deportivo' },
  { id: 'camioneta', nombre: 'Camioneta' },
  { id: 'vocho', nombre: 'Vocho' },
  { id: 'taxi', nombre: 'Taxi CDMX' },
  { id: 'moto', nombre: 'Moto' },
  { id: 'flecha', nombre: 'Flecha' },
];

export const COLORES_COCHE: { color: string; nombre: string }[] = [
  { color: '#d4558c', nombre: 'Rosa mexicano' },
  { color: '#f2eef0', nombre: 'Blanco' },
  { color: '#4a464d', nombre: 'Grafito' },
  { color: '#d6453c', nombre: 'Rojo' },
  { color: '#4f7cc0', nombre: 'Azul' },
  { color: '#3f9a6e', nombre: 'Verde' },
  { color: '#e0a447', nombre: 'Ámbar' },
  { color: '#a68fd8', nombre: 'Lila' },
];

/** El taxi lleva sus propios colores (blanco y rosa, como los de la CDMX). */
export const disenoConColor = (d: DisenoCoche) => d !== 'taxi';

// ---------- Piezas ----------

type Punto = [number, number]; // x: derecha, y: adelante (unidades ≈ metros de un coche real)
export type { Punto };
export interface Pieza {
  forma: Punto[];
  base: number;
  alto: number;
  color: string;
}

const VIDRIO = '#252633';
const LLANTA = '#141315';
const FARO = '#fff1d6';
const CALAVERA = '#e5534b';
const BLANCO_TAXI = '#f4f1f2';
const ROSA_TAXI = '#d4558c';

/** Rectángulo con esquinas redondeadas (ancho, largo, radio, centro). */
function redondeado(w: number, l: number, r: number, cx = 0, cy = 0, pasos = 4): Punto[] {
  const p: Punto[] = [];
  const esquinas: [number, number, number][] = [
    [w / 2 - r, l / 2 - r, 0],
    [-(w / 2 - r), l / 2 - r, 90],
    [-(w / 2 - r), -(l / 2 - r), 180],
    [w / 2 - r, -(l / 2 - r), 270],
  ];
  for (const [ex, ey, a0] of esquinas)
    for (let i = 0; i <= pasos; i++) {
      const a = ((a0 + (90 * i) / pasos) * Math.PI) / 180;
      p.push([cx + ex + r * Math.cos(a), cy + ey + r * Math.sin(a)]);
    }
  return p;
}
function elipse(w: number, l: number, cx = 0, cy = 0, pasos = 22): Punto[] {
  return Array.from({ length: pasos }, (_, i) => {
    const a = (i / pasos) * 2 * Math.PI;
    return [cx + (w / 2) * Math.cos(a), cy + (l / 2) * Math.sin(a)] as Punto;
  });
}
const caja = (w: number, l: number, cx: number, cy: number): Punto[] => [
  [cx - w / 2, cy - l / 2],
  [cx + w / 2, cy - l / 2],
  [cx + w / 2, cy + l / 2],
  [cx - w / 2, cy + l / 2],
];
/** Más oscuro (para el techo y detalles). */
function sombra(hex: string, k = 0.82): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((x) => Math.round(x * k));
  return `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

function llantas(ancho: number, y: number, w = 0.28, l = 0.66): Pieza[] {
  return [-1, 1].flatMap((lado) =>
    [-y, y].map((yy) => ({ forma: caja(w, l, (lado * ancho) / 2, yy), base: 0, alto: 0.6, color: LLANTA })),
  );
}
function luces(ancho: number, largo: number, alto: number): Pieza[] {
  const y = largo / 2 - 0.08;
  return [-1, 1].flatMap((lado) => [
    { forma: caja(0.38, 0.14, lado * (ancho / 2 - 0.32), y), base: alto - 0.32, alto: alto - 0.1, color: FARO },
    { forma: caja(0.36, 0.12, lado * (ancho / 2 - 0.32), -y), base: alto - 0.3, alto: alto - 0.1, color: CALAVERA },
  ]);
}

function sedan(c: string, techo = sombra(c)): Pieza[] {
  return [
    ...llantas(1.86, 1.35),
    { forma: redondeado(1.8, 4.4, 0.45), base: 0.25, alto: 0.95, color: c },
    { forma: redondeado(1.52, 2.2, 0.4, 0, -0.2), base: 0.95, alto: 1.36, color: VIDRIO },
    { forma: redondeado(1.36, 1.2, 0.3, 0, -0.45), base: 1.36, alto: 1.46, color: techo },
    ...luces(1.8, 4.4, 0.95),
  ];
}

export function piezas(d: DisenoCoche, c: string): Pieza[] {
  switch (d) {
    case 'sedan':
      return sedan(c);
    case 'taxi':
      return [
        ...sedan(BLANCO_TAXI, BLANCO_TAXI),
        // cofre y cajuela en rosa, con el letrero en el techo
        { forma: redondeado(1.7, 1.2, 0.35, 0, 1.55), base: 0.94, alto: 0.98, color: ROSA_TAXI },
        { forma: redondeado(1.7, 0.75, 0.3, 0, -1.75), base: 0.94, alto: 0.98, color: ROSA_TAXI },
        { forma: caja(0.62, 0.26, 0, -0.25), base: 1.46, alto: 1.64, color: ROSA_TAXI },
      ];
    case 'deportivo':
      return [
        ...llantas(1.96, 1.42, 0.32, 0.7),
        { forma: redondeado(1.92, 4.5, 0.55), base: 0.2, alto: 0.72, color: c },
        { forma: redondeado(1.45, 1.7, 0.45, 0, -0.35), base: 0.72, alto: 1.08, color: VIDRIO },
        { forma: redondeado(1.25, 1.0, 0.3, 0, -0.45), base: 1.08, alto: 1.14, color: sombra(c) },
        { forma: caja(1.84, 0.22, 0, -2.08), base: 0.95, alto: 1.05, color: sombra(c, 0.6) },
        { forma: caja(0.12, 0.22, -0.7, -2.0), base: 0.72, alto: 0.95, color: sombra(c, 0.6) },
        { forma: caja(0.12, 0.22, 0.7, -2.0), base: 0.72, alto: 0.95, color: sombra(c, 0.6) },
        ...luces(1.92, 4.5, 0.72),
      ];
    case 'camioneta':
      return [
        ...llantas(1.98, 1.45, 0.32, 0.78),
        { forma: redondeado(1.94, 4.7, 0.4), base: 0.35, alto: 1.15, color: c },
        { forma: redondeado(1.7, 3.0, 0.3, 0, -0.45), base: 1.15, alto: 1.68, color: VIDRIO },
        { forma: redondeado(1.6, 2.6, 0.25, 0, -0.55), base: 1.68, alto: 1.8, color: sombra(c) },
        { forma: caja(0.08, 2.2, -0.62, -0.55), base: 1.8, alto: 1.9, color: '#2b292d' },
        { forma: caja(0.08, 2.2, 0.62, -0.55), base: 1.8, alto: 1.9, color: '#2b292d' },
        ...luces(1.94, 4.7, 1.15),
      ];
    case 'vocho':
      return [
        ...llantas(1.62, 1.2, 0.26, 0.6),
        ...[-1, 1].flatMap((lado) =>
          [-1.2, 1.2].map((y) => ({ forma: elipse(0.55, 1.0, lado * 0.72, y), base: 0.22, alto: 0.78, color: sombra(c, 0.92) })),
        ),
        { forma: elipse(1.55, 4.0), base: 0.3, alto: 0.82, color: c },
        { forma: elipse(1.35, 2.0, 0, -0.25), base: 0.82, alto: 1.4, color: VIDRIO },
        { forma: elipse(1.12, 1.35, 0, -0.3), base: 1.4, alto: 1.5, color: c },
        { forma: elipse(0.3, 0.22, -0.5, 1.88), base: 0.6, alto: 0.78, color: FARO },
        { forma: elipse(0.3, 0.22, 0.5, 1.88), base: 0.6, alto: 0.78, color: FARO },
      ];
    case 'moto':
      // más grande que una moto real, para que se vea igual de bien que un coche
      return escalar(1.5, [
        { forma: caja(0.2, 0.62, 0, 0.82), base: 0, alto: 0.62, color: LLANTA },
        { forma: caja(0.22, 0.66, 0, -0.82), base: 0, alto: 0.64, color: LLANTA },
        { forma: redondeado(0.5, 1.9, 0.2), base: 0.38, alto: 0.82, color: c },
        { forma: redondeado(0.42, 0.7, 0.18, 0, -0.35), base: 0.82, alto: 0.92, color: '#1d1c1f' },
        { forma: caja(0.9, 0.08, 0, 0.62), base: 0.92, alto: 0.98, color: '#2b292d' },
        { forma: elipse(0.48, 0.5, 0, -0.15), base: 0.92, alto: 1.55, color: '#2b292d' },
        { forma: elipse(0.36, 0.36, 0, -0.1), base: 1.55, alto: 1.8, color: c },
        { forma: caja(0.18, 0.1, 0, 0.98), base: 0.62, alto: 0.78, color: FARO },
      ]);
    case 'flecha': {
      const flecha: Punto[] = [
        [0, 2.3],
        [1.45, -1.9],
        [0, -0.95],
        [-1.45, -1.9],
      ];
      const borde = flecha.map(([x, y]) => [x * 1.22, y * 1.16 + 0.05] as Punto);
      return [
        { forma: borde, base: 0, alto: 0.28, color: '#ffffff' },
        { forma: flecha, base: 0.28, alto: 0.6, color: c },
      ];
    }
  }
}

/** Agranda un diseño completo (forma y altura). */
function escalar(k: number, partes: Pieza[]): Pieza[] {
  return partes.map((p) => ({ ...p, forma: p.forma.map(([x, y]) => [x * k, y * k] as Punto), base: p.base * k, alto: p.alto * k }));
}

export const LARGO = 4.7; // unidades del diseño más largo: referencia para el tamaño en pantalla

// ---------- Vista plana (SVG) ----------

const ruta = (forma: Punto[]) => `M${forma.map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L')}Z`;

/** El coche visto desde arriba, apuntando hacia arriba. */
export function CocheVista({ diseno, color, tam = 44 }: { diseno: DisenoCoche; color: string; tam?: number }) {
  const partes = useMemo(() => piezas(diseno, color).slice().sort((a, b) => a.alto - b.alto), [diseno, color]);
  const m = 2.7;
  return (
    <View style={{ width: tam, height: tam }} pointerEvents="none">
      <Svg width={tam} height={tam} viewBox={`${-m} ${-m} ${2 * m} ${2 * m}`}>
        {diseno !== 'flecha' && (
          <Ellipse cx={0.12} cy={0.15} rx={diseno === 'moto' ? 0.7 : 1.15} ry={diseno === 'moto' ? 1.9 : 2.45} fill="rgba(0,0,0,0.35)" />
        )}
        <G>
          {partes.map((p, i) => (
            <Path
              key={i}
              d={ruta(p.forma)}
              fill={p.color}
              stroke={p.color === '#ffffff' ? undefined : 'rgba(0,0,0,0.28)'}
              strokeWidth={0.05}
            />
          ))}
        </G>
      </Svg>
    </View>
  );
}
