// Capa de puntos con índice por celdas: búsquedas rápidas por rectángulo, radio, "adelante del
// coche" y "sobre la ruta". La usan todas las capas de datos públicos (topes, tianguis, etc.).

import { difAngulo, distancia, rumbo } from '../motor/geo';
import { Punto } from '../motor/tipos';
import { cercaDeLinea, Linea } from '../nav/geometria';

export interface Cercano<T> {
  item: T;
  distancia: number;
}

export class Capa<T extends Punto> {
  private indice = new Map<string, T[]>();

  constructor(
    readonly items: T[],
    private tam = 0.01,
  ) {
    for (const it of items) this.indexar(it);
  }

  private indexar(it: T) {
    const k = this.clave(Math.floor(it.latitude / this.tam), Math.floor(it.longitude / this.tam));
    if (!this.indice.has(k)) this.indice.set(k, []);
    this.indice.get(k)!.push(it);
  }

  /** Agrega un punto que llegó después (p. ej. una gasolinera nueva en la lista del día). */
  agregar(it: T) {
    this.items.push(it);
    this.indexar(it);
  }

  private clave(i: number, j: number) {
    return `${i}:${j}`;
  }

  enRectangulo(sur: number, oeste: number, norte: number, este: number): T[] {
    const res: T[] = [];
    for (let i = Math.floor(sur / this.tam); i <= Math.floor(norte / this.tam); i++)
      for (let j = Math.floor(oeste / this.tam); j <= Math.floor(este / this.tam); j++)
        for (const c of this.indice.get(this.clave(i, j)) ?? [])
          if (c.latitude >= sur && c.latitude <= norte && c.longitude >= oeste && c.longitude <= este) res.push(c);
    return res;
  }

  /** Puntos a menos de `radio` m, del más cercano al más lejano. */
  cerca(p: Punto, radio: number, filtro?: (x: T) => boolean): Cercano<T>[] {
    const gLat = radio / 111000;
    const gLon = gLat / Math.cos((p.latitude * Math.PI) / 180);
    return this.enRectangulo(p.latitude - gLat, p.longitude - gLon, p.latitude + gLat, p.longitude + gLon)
      .filter((x) => !filtro || filtro(x))
      .map((item) => ({ item, distancia: distancia(p, item) }))
      .filter((c) => c.distancia <= radio)
      .sort((a, b) => a.distancia - b.distancia);
  }

  /**
   * El más cercano DELANTE del coche: dentro de un cono de `cono` grados alrededor del rumbo
   * (o a menos de `junto` m, donde el rumbo ya no importa).
   */
  adelante(
    p: Punto,
    rumboVehiculo: number | null,
    radio: number,
    { cono = 30, junto = 25, filtro }: { cono?: number; junto?: number; filtro?: (x: T) => boolean } = {},
  ): Cercano<T> | null {
    if (rumboVehiculo == null) return null;
    for (const c of this.cerca(p, radio, filtro))
      if (c.distancia <= junto || difAngulo(rumbo(p, c.item), rumboVehiculo) <= cono) return c;
    return null;
  }

  /** Puntos a menos de `separacion` m de la línea de una ruta (por cada punto, `separacion` puede variar). */
  sobreLinea(linea: Linea, separacion: number | ((x: T) => number), filtro?: (x: T) => boolean): T[] {
    if (linea.puntos.length < 2) return [];
    const sep = typeof separacion === 'number' ? () => separacion : separacion;
    const lats = linea.puntos.map((q) => q.latitude);
    const lons = linea.puntos.map((q) => q.longitude);
    const m = 0.005;
    return this.enRectangulo(
      Math.min(...lats) - m,
      Math.min(...lons) - m,
      Math.max(...lats) + m,
      Math.max(...lons) + m,
    ).filter((x) => (!filtro || filtro(x)) && cercaDeLinea(linea, x, sep(x)) != null);
  }
}
