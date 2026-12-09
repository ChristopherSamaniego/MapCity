// Tu coche levantado en 3D sobre el mapa de MapLibre (las piezas de cada diseño, en bloques).

import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import { useMemo } from 'react';
import { useVistaMapa } from '../contexto';
import { LARGO, piezas, type Punto } from '../disenos';
import type { Coche3DProps } from '../tipos';
import { RANURA } from './estilo';

// ---------- Coche en 3D sobre el mapa ----------

/**
 * El coche levantado en 3D en su posición, girado hacia su rumbo. Su tamaño se ajusta al zoom para
 * que en pantalla mida siempre unos 54 px de largo.
 */
export function Coche3D({
  posicion,
  rumbo,
  diseno,
  color,
}: Coche3DProps) {
  const { zoom } = useVistaMapa();
  const lat = posicion.latitude;
  // metros por pixel en MapLibre (mosaicos de 512 px)
  const mpp = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
  const escala = Math.round(((54 * mpp) / LARGO) * 10) / 10; // se redondea para no recalcular a cada cuadro
  const data = useMemo<GeoJSON.FeatureCollection>(() => {
    const h = (rumbo * Math.PI) / 180;
    const cos = Math.cos(h);
    const sin = Math.sin(h);
    const mLat = 110540;
    const mLon = 111320 * Math.cos((lat * Math.PI) / 180);
    const aMapa = ([x, y]: Punto): [number, number] => {
      const este = (x * cos + y * sin) * escala;
      const norte = (-x * sin + y * cos) * escala;
      return [posicion.longitude + este / mLon, lat + norte / mLat];
    };
    return {
      type: 'FeatureCollection',
      features: piezas(diseno, color).map((p) => {
        const anillo = p.forma.map(aMapa);
        anillo.push(anillo[0]);
        return {
          type: 'Feature',
          geometry: { type: 'Polygon', coordinates: [anillo] },
          properties: { color: p.color, base: p.base * escala * 0.8, alto: p.alto * escala * 0.8 },
        };
      }),
    };
  }, [posicion.longitude, lat, rumbo, diseno, color, escala]);
  return (
    <GeoJSONSource id="coche-3d" data={data}>
      <Layer
        id="coche-3d"
        type="fill-extrusion"
        beforeId={RANURA.encima}
        paint={{
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-height': ['get', 'alto'],
          'fill-extrusion-opacity': 1,
          'fill-extrusion-vertical-gradient': true,
        }}
      />
    </GeoJSONSource>
  );
}
