// Tus lugares guardados y el proceso de agregar, acomodar en el mapa o editar uno.

import { useEffect, useState } from 'react';
import { cargarLugares, conLugar, esFijo, guardarLugares, type LugarGuardado, lugarNuevo, sinLugar } from '../datos/lugaresGuardados';
import type { Punto } from '../motor/tipos';
import { textoDireccion } from '../nav/geocodificador';

export interface Edicion {
  lugar: LugarGuardado;
  nuevo: boolean;
  paso: 'ubicar' | 'datos'; // acomodar el pin en el mapa, o nombre y figura
  regresa: boolean; // al cancelar el mapa, vuelve a la hoja de datos
}

/** `centro`: hacia dónde mira el mapa (para decir la dirección que hay bajo el pin). */
export function useLugares(centro: Punto, onAviso: (texto: string) => void) {
  const [lugares, setLugares] = useState<LugarGuardado[]>([]);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [elegido, setElegido] = useState<string | null>(null); // el que se tocó en el mapa
  const [guardando, setGuardando] = useState(false);
  const [direccion, setDireccion] = useState<{ clave: string; texto: string } | null>(null);

  useEffect(() => {
    cargarLugares().then(setLugares);
  }, []);

  // Dirección bajo el pin, cuando el mapa deja de moverse
  const ubicando = edicion?.paso === 'ubicar';
  const { latitude, longitude } = centro;
  const clave = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
  useEffect(() => {
    if (!ubicando) return;
    let vigente = true;
    const id = setTimeout(() => {
      textoDireccion({ latitude, longitude }).then((texto) => vigente && setDireccion({ clave, texto }));
    }, 700);
    return () => {
      vigente = false;
      clearTimeout(id);
    };
  }, [ubicando, clave, latitude, longitude]);

  const aplicar = (lista: LugarGuardado[]) => {
    setLugares(lista);
    guardarLugares(lista).catch(() => onAviso('⚠️ No se pudo guardar el lugar en el teléfono'));
  };
  const guardar = (l: LugarGuardado, aviso: string) => {
    aplicar(conLugar(lugares, l));
    setEdicion(null);
    setElegido(null);
    onAviso(aviso);
  };

  return {
    lugares,
    edicion,
    ubicando,
    guardando,
    direccion: direccion && direccion.clave === clave ? direccion.texto : null,
    elegido: lugares.find((l) => l.id === elegido) ?? null,
    elegir: setElegido,

    /** Empieza a agregar: 'casa', 'trabajo' u otro. Primero se acomoda en el mapa. */
    agregar(id: string | null, p: Punto, datos?: { nombre: string; detalle: string }) {
      const nuevoId = id ?? `l${Date.now().toString(36)}`;
      setElegido(null);
      setDireccion(null);
      setEdicion({ lugar: { ...lugarNuevo(nuevoId, p), ...datos }, nuevo: true, paso: 'ubicar', regresa: false });
    },
    editar(l: LugarGuardado) {
      setElegido(null);
      setEdicion({ lugar: l, nuevo: false, paso: 'datos', regresa: false });
    },
    /** Acomodar en el mapa; `desdeHoja` si se estaba editando (para volver a la hoja al cancelar). */
    mover(l: LugarGuardado, desdeHoja: boolean) {
      setElegido(null);
      setDireccion(null);
      setEdicion({ lugar: l, nuevo: desdeHoja && !!edicion?.nuevo, paso: 'ubicar', regresa: desdeHoja });
    },
    /** El pin quedó en `p`. Casa, Trabajo y los que ya existían se guardan; a los nuevos les falta el nombre. */
    async confirmarPunto(p: Punto) {
      if (!edicion || guardando) return;
      setGuardando(true);
      const sabida = direccion && direccion.clave === `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`;
      const detalle = sabida ? direccion.texto : await textoDireccion(p);
      setGuardando(false);
      const lugar = { ...edicion.lugar, latitude: p.latitude, longitude: p.longitude, detalle };
      if (edicion.nuevo && !esFijo(lugar.id)) return setEdicion({ lugar, nuevo: true, paso: 'datos', regresa: false });
      guardar(lugar, edicion.nuevo ? `${lugar.nombre} quedó en el mapa. Tócalo para cambiarlo` : `${lugar.nombre}: ubicación cambiada`);
    },
    guardarDatos(l: LugarGuardado) {
      guardar(l, `${l.nombre}: guardado`);
    },
    eliminar() {
      if (!edicion) return;
      aplicar(sinLugar(lugares, edicion.lugar.id));
      setEdicion(null);
      setElegido(null);
    },
    cancelarMapa() {
      setEdicion((x) => (x?.regresa ? { ...x, paso: 'datos', regresa: false } : null));
    },
    cancelar() {
      setEdicion(null);
    },
  };
}
