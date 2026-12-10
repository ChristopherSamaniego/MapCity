// Lo que la app dibuja sobre el mapa: marcadores (vistas de React), líneas, círculos y capas de
// puntos. Los semáforos van en una capa nativa (no una vista por semáforo): así caben cientos sin
// trabar el teléfono.

import { GeoJSONSource, Layer, type LineLayerSpecification, Marker } from '@maplibre/maplibre-react-native';
import { type ReactElement, useMemo } from 'react';
import { View } from 'react-native';
import { useMapa, useVistaMapa } from '../contexto';
import type { Coord, LineasProps, PuntoCapa } from '../tipos';
import { RANURA, type Ranura } from './estilo';

const lngLat = (c: Coord): [number, number] => [c.longitude, c.latitude];
const linea = (puntos: Coord[]): GeoJSON.LineString => ({ type: 'LineString', coordinates: puntos.map(lngLat) });

// ---------- Marcador ----------

/**
 * Marcador con una vista. Si tiene título, al tocarlo se muestra una ficha (como el globo de los
 * mapas). `rumbo` gira la vista según hacia dónde apunta en el mundo (p. ej. el coche), corrigiendo
 * el giro del mapa.
 */
export function Marcador({
  coordinate,
  title,
  description,
  onPress,
  rumbo,
  anchor = 'center',
  children,
}: {
  coordinate: Coord;
  title?: string;
  description?: string;
  onPress?: () => void;
  rumbo?: number;
  anchor?: 'center' | 'bottom';
  children: ReactElement;
}) {
  const mapa = useMapa();
  return (
    <Marker
      lngLat={lngLat(coordinate)}
      anchor={anchor}
      onPress={() => {
        mapa.tocoMarcador();
        if (onPress) onPress();
        else if (title) mapa.mostrarFicha({ titulo: title, detalle: description });
      }}
    >
      {rumbo != null ? <Girado rumbo={rumbo}>{children}</Girado> : children}
    </Marker>
  );
}

/** Gira la vista según su rumbo en el mundo, descontando el giro del mapa. */
function Girado({ rumbo, children }: { rumbo: number; children: ReactElement }) {
  const vista = useVistaMapa();
  return <View style={{ transform: [{ rotate: `${rumbo - vista.rumbo}deg` }] }}>{children}</View>;
}

// ---------- Líneas ----------

/** Una línea (p. ej. la ruta), con borde opcional debajo. */
export function Linea({
  id,
  puntos,
  color,
  ancho,
  borde,
  punteada,
  extremos = 'round',
  ranura = 'bajo',
  onPress,
}: {
  id: string;
  puntos: Coord[];
  color: string;
  ancho: number;
  borde?: { color: string; ancho: number };
  punteada?: number[];
  extremos?: 'round' | 'butt';
  ranura?: Ranura;
  onPress?: () => void;
}) {
  const mapa = useMapa();
  const data = useMemo(() => linea(puntos), [puntos]);
  if (puntos.length < 2) return null;
  return (
    <GeoJSONSource
      id={`l-${id}`}
      data={data}
      hitbox={onPress ? { top: 12, right: 12, bottom: 12, left: 12 } : undefined}
      onPress={
        onPress
          ? () => {
              mapa.tocoMarcador();
              onPress();
            }
          : undefined
      }
    >
      {borde ? (
        <Layer
          id={`l-${id}-borde`}
          type="line"
          beforeId={RANURA[ranura]}
          layout={{ 'line-cap': extremos, 'line-join': 'round' }}
          paint={{ 'line-color': borde.color, 'line-width': borde.ancho }}
        />
      ) : null}
      <Layer
        id={`l-${id}`}
        type="line"
        beforeId={RANURA[ranura]}
        layout={{ 'line-cap': extremos, 'line-join': 'round' }}
        paint={{
          'line-color': color,
          'line-width': ancho,
          ...(punteada ? { 'line-dasharray': punteada } : {}),
        }}
      />
    </GeoJSONSource>
  );
}

type AnchoLinea = NonNullable<NonNullable<LineLayerSpecification['paint']>['line-width']>;
/** Crece con el zoom igual que las calles del mapa (ver estilo.ts); el valor es el de muy cerca. */
const conZoom = (dato: 'ancho' | 'desfase'): AnchoLinea => [
  'interpolate',
  ['exponential', 1.6],
  ['zoom'],
  11,
  ['*', ['get', dato], 0.12],
  14,
  ['*', ['get', dato], 0.28],
  18,
  ['get', dato],
];

/** Muchas líneas en una sola capa (calles de cruces peligrosos, tianguis...), cada una con su color y ancho. */
export function Lineas({
  id,
  lineas,
  porZoom,
  punteada,
  extremos = 'round',
  ranura = 'bajo',
}: LineasProps) {
  const data = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: lineas
        .filter((l) => l.puntos.length > 1)
        .map((l) => ({ type: 'Feature', geometry: linea(l.puntos), properties: { color: l.color, ancho: l.ancho, desfase: l.desfase ?? 0 } })),
    }),
    [lineas],
  );
  return (
    <GeoJSONSource id={`ls-${id}`} data={data}>
      <Layer
        id={`ls-${id}`}
        type="line"
        beforeId={RANURA[ranura]}
        layout={{ 'line-cap': extremos, 'line-join': 'round' }}
        paint={{
          'line-color': ['get', 'color'],
          'line-width': porZoom ? conZoom('ancho') : ['get', 'ancho'],
          ...(porZoom ? { 'line-offset': conZoom('desfase') } : {}),
          ...(punteada ? { 'line-dasharray': punteada } : {}),
        }}
      />
    </GeoJSONSource>
  );
}

// ---------- Círculos (zonas con radio en metros) ----------

const poligonoCirculo = (c: Coord, radio: number, lados = 40): GeoJSON.Polygon => {
  const dLat = radio / 110540;
  const dLon = radio / (111320 * Math.cos((c.latitude * Math.PI) / 180));
  const anillo: [number, number][] = [];
  for (let i = 0; i <= lados; i++) {
    const a = (i / lados) * 2 * Math.PI;
    anillo.push([c.longitude + dLon * Math.cos(a), c.latitude + dLat * Math.sin(a)]);
  }
  return { type: 'Polygon', coordinates: [anillo] };
};

/** Varias zonas circulares (radio en metros) del mismo color, en una sola capa. */
export function Circulos({
  id,
  zonas,
  relleno,
  borde,
}: {
  id: string;
  zonas: (Coord & { radio: number })[];
  relleno: string;
  borde: string;
}) {
  const data = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: zonas.map((z) => ({ type: 'Feature', geometry: poligonoCirculo(z, z.radio), properties: {} })),
    }),
    [zonas],
  );
  return (
    <GeoJSONSource id={`c-${id}`} data={data}>
      <Layer id={`c-${id}-relleno`} type="fill" beforeId={RANURA.bajo} paint={{ 'fill-color': relleno }} />
      <Layer id={`c-${id}-borde`} type="line" beforeId={RANURA.bajo} paint={{ 'line-color': borde, 'line-width': 1 }} />
    </GeoJSONSource>
  );
}

// ---------- Puntos en una capa nativa ----------

/** Puntos dibujados por el mapa (rápido aunque sean cientos). Al tocar uno, `onPress` recibe su id. */
export function CapaPuntos({
  id,
  puntos,
  onPress,
}: {
  id: string;
  puntos: PuntoCapa[];
  onPress?: (id: string) => void;
}) {
  const mapa = useMapa();
  const data = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: puntos.map((p) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: lngLat(p) },
        properties: {
          id: p.id,
          color: p.color,
          radio: p.radio,
          borde: p.borde ?? '#ffffff',
          bordeAncho: p.bordeAncho ?? 2,
          texto: p.texto ?? '',
        },
      })),
    }),
    [puntos],
  );
  const hayTexto = puntos.some((p) => p.texto);
  return (
    <GeoJSONSource
      id={`p-${id}`}
      data={data}
      hitbox={{ top: 10, right: 10, bottom: 10, left: 10 }}
      onPress={
        onPress
          ? (e) => {
              const f = e.nativeEvent.features?.[0];
              const pid = f?.properties?.id;
              if (pid != null) {
                mapa.tocoMarcador();
                onPress(String(pid));
              }
            }
          : undefined
      }
    >
      <Layer
        id={`p-${id}`}
        type="circle"
        beforeId={RANURA.puntos}
        paint={{
          'circle-color': ['get', 'color'],
          'circle-radius': ['get', 'radio'],
          'circle-stroke-color': ['get', 'borde'],
          'circle-stroke-width': ['get', 'bordeAncho'],
          'circle-pitch-alignment': 'viewport',
        }}
      />
      {hayTexto ? (
        <Layer
          id={`p-${id}-texto`}
          type="symbol"
          beforeId={RANURA.puntos}
          layout={{
            'text-field': ['get', 'texto'],
            'text-font': ['Noto Sans Bold'],
            'text-size': 11,
            'text-allow-overlap': true,
            'text-ignore-placement': true,
          }}
          paint={{ 'text-color': '#ffffff' }}
        />
      ) : null}
    </GeoJSONSource>
  );
}
