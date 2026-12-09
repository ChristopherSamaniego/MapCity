// El coche se desliza entre lecturas del GPS (llegan una por segundo) en lugar de brincar.

import { useEffect, useMemo, useRef, useState } from 'react';
import { distancia } from '../motor/geo';
import { CocheVista, type DisenoCoche } from './disenos';
import { Coche3D, Marcador } from './index';
import type { Coord } from './tipos';

const PASO_MS = 40; // ~25 cuadros por segundo: fluido sin cargar el puente con el mapa
const SALTO_M = 150; // más lejos que esto (GPS recuperado, túnel): se pone ahí sin animar

const difAngulo = (a: number, b: number) => ((b - a + 540) % 360) - 180;

interface Estado {
  p: Coord;
  r: number;
}

/** Posición y rumbo que van alcanzando poco a poco a los del GPS, al ritmo con que llegan. */
export function useMovimientoSuave(destino: Coord, rumbo: number): Estado {
  const [actual, setActual] = useState<Estado>({ p: destino, r: rumbo });
  const mostrado = useRef<Estado>(actual);
  const ultimaLectura = useRef(0);
  const { latitude, longitude } = destino;

  useEffect(() => {
    const ahora = Date.now();
    // La animación dura lo mismo que el tiempo entre lecturas: el coche nunca se detiene a esperar
    const dur = ultimaLectura.current ? Math.min(1500, Math.max(300, ahora - ultimaLectura.current)) : 0;
    ultimaLectura.current = ahora;
    const desde = mostrado.current;
    const hasta = { latitude, longitude };
    const salto = dur === 0 || distancia(desde.p, hasta) > SALTO_M;
    let id: ReturnType<typeof setTimeout>;
    const paso = () => {
      const k = salto ? 1 : Math.min(1, (Date.now() - ahora) / dur);
      const e = 1 - (1 - k) * (1 - k) * 0.35 - 0.65 * (1 - k); // casi lineal, con un leve frenado al final
      mostrado.current = {
        p: {
          latitude: desde.p.latitude + (hasta.latitude - desde.p.latitude) * e,
          longitude: desde.p.longitude + (hasta.longitude - desde.p.longitude) * e,
        },
        r: (desde.r + difAngulo(desde.r, rumbo) * e + 360) % 360,
      };
      setActual(mostrado.current);
      if (k < 1) id = setTimeout(paso, PASO_MS);
    };
    id = setTimeout(paso, 0);
    return () => clearTimeout(id);
  }, [latitude, longitude, rumbo]);

  return actual;
}

/** Tu coche en el mapa, deslizándose entre lecturas: en 3D (si el mapa lo permite) o visto desde arriba. */
export function CocheEnMapa({
  posicion,
  rumbo,
  tresD,
  diseno,
  color,
}: {
  posicion: Coord;
  rumbo: number;
  tresD: boolean;
  diseno: DisenoCoche;
  color: string;
}) {
  const { p, r } = useMovimientoSuave(posicion, rumbo);
  // El dibujo no cambia en cada cuadro: solo se mueve y gira el marcador
  const vista = useMemo(() => <CocheVista diseno={diseno} color={color} tam={46} />, [diseno, color]);
  if (tresD) return <Coche3D posicion={p} rumbo={r} diseno={diseno} color={color} />;
  return (
    <Marcador coordinate={p} rumbo={r}>
      {vista}
    </Marcador>
  );
}
