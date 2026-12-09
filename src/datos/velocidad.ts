// Límite de velocidad en vías primarias de la CDMX (SEMOVI, Datos Abiertos CDMX).
// Actualizar: npm run velocidades. En calles secundarias se usan las señales que vio Mapillary.

import datos from './velocidades.json';
import senales from './senales.json';
import { Capa } from './capa';
import { difAngulo, distancia, rumbo } from '../motor/geo';
import { Punto } from '../motor/tipos';

interface Segmento {
  a: Punto;
  b: Punto;
  vel: number;
  nombre: string;
}

const TAM = 0.005; // ~550 m
const indice = new Map<string, Segmento[]>();

for (const [vel, nombre, plano] of datos.tramos as [number, string, number[]][]) {
  for (let i = 0; i + 3 < plano.length; i += 2) {
    const seg: Segmento = {
      a: { latitude: plano[i], longitude: plano[i + 1] },
      b: { latitude: plano[i + 2], longitude: plano[i + 3] },
      vel,
      nombre,
    };
    // Se registra en todas las celdas que toca su caja
    for (let x = Math.floor(Math.min(seg.a.latitude, seg.b.latitude) / TAM); x <= Math.floor(Math.max(seg.a.latitude, seg.b.latitude) / TAM); x++)
      for (let y = Math.floor(Math.min(seg.a.longitude, seg.b.longitude) / TAM); y <= Math.floor(Math.max(seg.a.longitude, seg.b.longitude) / TAM); y++) {
        const k = `${x}:${y}`;
        if (!indice.has(k)) indice.set(k, []);
        indice.get(k)!.push(seg);
      }
  }
}

/** Distancia (m) de p al segmento ab, en aproximación plana. */
function distSegmento(p: Punto, a: Punto, b: Punto): number {
  const k = Math.cos((p.latitude * Math.PI) / 180) * 111320;
  const ax = (a.longitude - p.longitude) * k;
  const ay = (a.latitude - p.latitude) * 111320;
  const bx = (b.longitude - p.longitude) * k;
  const by = (b.latitude - p.latitude) * 111320;
  const dx = bx - ax;
  const dy = by - ay;
  const L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

const RADIO = 18; // m

/**
 * Límite en la vía por la que vas (km/h) o null. Exige que la vía vaya en tu misma dirección y
 * toma la más cercana. Si hay otra paralela casi igual de cerca con otro límite (central a 80 y
 * lateral a 40), se marca como dudoso: se muestra, pero no se avisa por voz.
 */
export function limiteEn(
  p: Punto,
  rumboVehiculo: number | null,
): { vel: number; nombre: string; dudoso: boolean } | null {
  if (rumboVehiculo == null) return null;
  const x = Math.floor(p.latitude / TAM);
  const y = Math.floor(p.longitude / TAM);
  const cerca = [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => indice.get(`${x + i}:${y + j}`) ?? []));
  const candidatos: { s: Segmento; d: number }[] = [];
  for (const s of cerca) {
    const d = distSegmento(p, s.a, s.b);
    if (d > RADIO) continue;
    const r = rumbo(s.a, s.b);
    if (Math.min(difAngulo(r, rumboVehiculo), difAngulo((r + 180) % 360, rumboVehiculo)) > 30) continue;
    candidatos.push({ s, d });
  }
  if (!candidatos.length) return null;
  candidatos.sort((a, b) => a.d - b.d);
  const [mejor] = candidatos;
  const dudoso = candidatos.some((c) => c.s.vel !== mejor.s.vel && c.d - mejor.d < 8);
  return { vel: mejor.s.vel, nombre: mejor.s.nombre, dudoso };
}

// ---------- Calles secundarias: señales de límite vistas por Mapillary ----------
// Al pasar junto a una señal se toma su límite y se mantiene hasta otra señal, 800 m después o
// al dar vuelta. Una señal suelta no dice para qué sentido es: el límite se muestra pero se marca
// dudoso (no hay aviso por voz).

interface SenalVel extends Punto {
  vel: number;
}
const SENALES = new Capa<SenalVel>(
  (senales.velocidad as [number, number, number][])
    .filter(([, , vel]) => vel >= 20) // 10 y 15 km/h son de estacionamientos y calles privadas
    .map(([lat, lon, vel]) => ({ latitude: lat, longitude: lon, vel })),
  0.005,
);
export const totalSenalesVelocidad = SENALES.items.length;

const VIGENCIA_SENAL = 800; // m
const GIRO = 60; // grados

export class MemoriaSenal {
  private vigente: { vel: number; rumbo: number; metros: number } | null = null;
  private ultimo: Punto | null = null;

  actualizar(p: Punto, rumboVehiculo: number | null): { vel: number; nombre: string; dudoso: boolean } | null {
    if (this.ultimo && this.vigente) this.vigente.metros += distancia(this.ultimo, p);
    this.ultimo = p;
    if (rumboVehiculo == null) return null;
    const s = SENALES.adelante(p, rumboVehiculo, 15, { cono: 45, junto: 8 });
    if (s) this.vigente = { vel: s.item.vel, rumbo: rumboVehiculo, metros: 0 };
    const v = this.vigente;
    if (v && (v.metros > VIGENCIA_SENAL || difAngulo(v.rumbo, rumboVehiculo) > GIRO)) this.vigente = null;
    return this.vigente ? { vel: this.vigente.vel, nombre: 'Señal de la calle', dudoso: true } : null;
  }

  reiniciar() {
    this.vigente = null;
    this.ultimo = null;
  }
}
