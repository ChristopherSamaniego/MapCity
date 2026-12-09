// Contexto del mapa (común a las dos versiones) y la ficha que aparece al tocar un marcador.
// Dos contextos: las acciones no cambian (los marcadores no se redibujan al mover la cámara);
// la vista (rumbo y zoom) cambia con la cámara y solo la lee lo que gira con el mapa.

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { elevacion, LETRA, useTema } from '../ui/tema';

export interface Ficha {
  titulo: string;
  detalle?: string;
}
export interface Acciones {
  mostrarFicha: (f: Ficha | null) => void;
  tocoMarcador: () => void;
}
export interface Vista {
  rumbo: number; // a dónde apunta el mapa (grados desde el norte)
  zoom: number; // zoom de MapLibre (mosaicos de 512 px)
}

export const AccionesContexto = createContext<Acciones>({ mostrarFicha: () => {}, tocoMarcador: () => {} });
export const VistaContexto = createContext<Vista>({ rumbo: 0, zoom: 14 });
export const useMapa = () => useContext(AccionesContexto);
export const useVistaMapa = () => useContext(VistaContexto);

/** Estado de la ficha y de los toques a marcadores (para no confundirlos con un toque al mapa). */
export function useFicha() {
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const ultimoToque = useRef(0);
  useEffect(() => {
    if (!ficha) return;
    const id = setTimeout(() => setFicha(null), 7000);
    return () => clearTimeout(id);
  }, [ficha]);
  const acciones = useMemo<Acciones>(
    () => ({
      mostrarFicha: setFicha,
      tocoMarcador: () => {
        ultimoToque.current = Date.now();
      },
    }),
    [],
  );
  /** true si el toque al mapa en realidad fue a un marcador. */
  const fueMarcador = () => Date.now() - ultimoToque.current < 400;
  return { ficha, setFicha, acciones, fueMarcador };
}

export function FichaMapa({ ficha, onCerrar }: { ficha: Ficha; onCerrar: () => void }) {
  const t = useTema();
  return (
    <Pressable
      onPress={onCerrar}
      style={[estilos.ficha, { backgroundColor: t.fondo, borderColor: t.borde }, elevacion(t, 6)]}
    >
      <Text style={[estilos.titulo, { color: t.texto }]} numberOfLines={2}>
        {ficha.titulo}
      </Text>
      {!!ficha.detalle && (
        <Text style={[estilos.detalle, { color: t.textoSec }]} numberOfLines={3}>
          {ficha.detalle}
        </Text>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  ficha: {
    position: 'absolute',
    top: 112,
    left: 12,
    right: 64,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 2,
  },
  titulo: { fontSize: 15, fontFamily: LETRA.fuerte },
  detalle: { fontSize: 13 },
});
