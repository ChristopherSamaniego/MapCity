// El tráfico de MapCity pintado en todas las calles que se ven (las que ya tienen mediciones).

import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { actualizarFlujoMapa, flujoAhora } from '../datos/flujo';
import { callesDe, mosaicoDe } from '../datos/teselas';
import type { Region } from '../mapa';
import { type CallePintada, type DatosCalles, type Mosaico, pintarCalles } from '../motor/calles';
import { CUADRO } from '../motor/flujo';

const CADA = 60000; // ms
const ZOOM_LEJOS = 0.13; // grados que se ven de alto: más lejos no se distinguen las calles
const ZOOM_TODAS = 0.05; // más cerca que esto, también las calles chicas
const MAX_MOSAICOS = 24;
const NADA: CallePintada[] = [];

/** Los mosaicos a la vista donde hay algo medido, del centro hacia afuera. */
function mosaicosConDatos(r: Region, datos: DatosCalles): [number, number][] {
  const [x0, y0] = mosaicoDe(r.latitude + r.latitudeDelta / 2, r.longitude - r.longitudeDelta / 2);
  const [x1, y1] = mosaicoDe(r.latitude - r.latitudeDelta / 2, r.longitude + r.longitudeDelta / 2);
  const res = new Map<string, [number, number]>();
  for (const k of datos.keys()) {
    const [i, j] = k.split(',').map(Number);
    const [x, y] = mosaicoDe((i + 0.5) * CUADRO, (j + 0.5) * CUADRO);
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) res.set(`${x}/${y}`, [x, y]);
  }
  const lejos = ([x, y]: [number, number]) => Math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2);
  return [...res.values()].sort((a, b) => lejos(a) - lejos(b)).slice(0, MAX_MOSAICOS);
}

const firmaDe = (ls: CallePintada[]) => ls.map((l) => `${l.puntos[0].latitude},${l.puntos[0].longitude}${l.color}${l.puntos.length}`).join(';');

export function useTraficoCalles(region: Region, encendido: boolean): CallePintada[] {
  const [lineas, setLineas] = useState<CallePintada[]>(NADA);
  const activo = encendido && region.latitudeDelta <= ZOOM_LEJOS;
  const todas = region.latitudeDelta <= ZOOM_TODAS;
  // Solo se recalcula al llegar a otro pedazo de ciudad, no con cada movimiento del mapa
  const [x0, y0] = mosaicoDe(region.latitude + region.latitudeDelta / 2, region.longitude - region.longitudeDelta / 2);
  const [x1, y1] = mosaicoDe(region.latitude - region.latitudeDelta / 2, region.longitude + region.longitudeDelta / 2);
  const zona = `${x0},${y0},${x1},${y1}`;
  const vista = useRef(region);
  useEffect(() => {
    vista.current = region;
  }, [region]);

  useEffect(() => {
    if (!activo) return;
    let vigente = true;
    let firma: string | null = null;
    const pintar = async () => {
      const datos = flujoAhora();
      const ms = await Promise.all(mosaicosConDatos(vista.current, datos).map(([x, y]) => callesDe(x, y)));
      if (!vigente) return;
      const nuevas = pintarCalles(ms.filter((m): m is Mosaico => !!m), datos, todas);
      const f = firmaDe(nuevas);
      if (f === firma) return;
      firma = f;
      setLineas(nuevas);
    };
    const pasada = async () => {
      if (AppState.currentState !== 'active') return;
      await pintar(); // lo que ya está en el teléfono, de inmediato
      if (!vigente) return;
      await actualizarFlujoMapa(vista.current);
      if (vigente) await pintar();
    };
    const seguro = () => void pasada().catch(() => undefined);
    const inicio = setTimeout(seguro, 300); // mientras se mueve el mapa, se espera
    const id = setInterval(seguro, CADA);
    return () => {
      vigente = false;
      clearTimeout(inicio);
      clearInterval(id);
    };
  }, [activo, todas, zona]);

  return activo ? lineas : NADA;
}
