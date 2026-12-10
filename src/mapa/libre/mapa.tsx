// Mapa de la app sobre MapLibre (versión compilada). Expone la misma forma de trabajar que tenía con react-native-maps
// (animateCamera, animateToRegion, fitToCoordinates, getCamera, región visible) para que el resto
// de la app no dependa de la librería, y agrega lo que Google no deja hacer: edificios con el
// estilo de la app, la ruta siempre encima de los edificios y el edificio del destino resaltado.

import {
  Camera,
  type CameraRef,
  GeoJSONSource,
  Layer,
  Map,
  type MapRef,
  OfflineManager,
  UserLocation,
  type ViewState,
} from '@maplibre/maplibre-react-native';
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { edificioEn } from '../edificio';
import { AccionesContexto, FichaMapa, useFicha, VistaContexto } from '../contexto';
import type { Coord, MapaProps, Region } from '../tipos';
import { ROSA, useTema } from '../../ui/tema';
import { CAPA_EDIFICIOS, estiloMapa, RANURA } from './estilo';

// MapLibre usa mosaicos de 512 px: para la misma escala su zoom es 1 nivel menor que el de Google.
const DZ = 1;
const ANCHO = Dimensions.get('window').width;
const lngLat = (c: Coord): [number, number] => [c.longitude, c.latitude];
const zoomDeRegion = (r: Region) => Math.log2(((ANCHO / 256) * 360) / Math.max(r.longitudeDelta, 1e-6)) - DZ;
const regionDeVista = (v: ViewState): Region => {
  const lonDelta = ((ANCHO / 256) * 360) / 2 ** (v.zoom + DZ);
  const [, s, , n] = v.bounds;
  return {
    longitude: v.center[0],
    latitude: v.center[1],
    longitudeDelta: lonDelta,
    // Con el mapa inclinado los límites crecen hacia el horizonte; se usa el alto plano equivalente
    latitudeDelta: Math.min(Math.abs(n - s), lonDelta * 2.2 * Math.cos((v.center[1] * Math.PI) / 180)),
  };
};

/** Lo que vas viendo del mapa se guarda en el teléfono para cuando no haya señal (de fábrica, solo 50 MB). */
const MAPA_GUARDADO = 300 * 1024 * 1024;

// ---------- Mapa ----------

export function Mapa({
  ref,
  initialRegion,
  noche,
  enfoque,
  tresD,
  mostrarUbicacion,
  resaltar,
  onRegionChangeComplete,
  onGesto,
  onPress,
  onLongPress,
  children,
}: MapaProps) {
  const t = useTema();
  const mapa = useRef<MapRef>(null);
  const camara = useRef<CameraRef>(null);
  const [inicial] = useState(initialRegion); // solo cuenta al montarse
  const tamano = useRef<{ width: number; height: number } | null>(null);
  const [vista, setVista] = useState({ rumbo: 0, zoom: zoomDeRegion(inicial) });
  const { ficha, setFicha, acciones, fueMarcador } = useFicha();
  const estilo = useMemo(() => estiloMapa(noche, enfoque, tresD), [noche, enfoque, tresD]);

  useEffect(() => {
    OfflineManager.setMaximumAmbientCacheSize(MAPA_GUARDADO).catch(() => undefined);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      animateCamera(c, o) {
        const duration = o?.duration ?? 500;
        const resto = {
          ...(c.zoom != null ? { zoom: c.zoom - DZ } : {}),
          ...(c.heading != null ? { bearing: c.heading } : {}),
          ...(c.pitch != null ? { pitch: c.pitch } : {}),
        };
        if (c.center) camara.current?.easeTo({ center: lngLat(c.center), ...resto, duration, easing: 'ease' });
        else camara.current?.setStop({ ...resto, duration, easing: 'ease' });
      },
      animateToRegion(r, duracion = 500) {
        camara.current?.easeTo({ center: lngLat(r), zoom: zoomDeRegion(r), duration: duracion, easing: 'ease' });
      },
      fitToCoordinates(puntos, o) {
        if (!puntos.length) return;
        const lons = puntos.map((p) => p.longitude);
        const lats = puntos.map((p) => p.latitude);
        camara.current?.fitBounds([Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)], {
          padding: o?.edgePadding,
          bearing: 0,
          pitch: 0,
          duration: o?.animated === false ? 0 : 700,
        });
      },
      async getCamera() {
        const v = await mapa.current!.getViewState();
        return {
          center: { longitude: v.center[0], latitude: v.center[1] },
          heading: v.bearing,
          pitch: v.pitch,
          zoom: v.zoom + DZ,
        };
      },
      async centroPantalla() {
        const s = tamano.current;
        // El centro de la cámara puede no ser el de la pantalla (los márgenes al encuadrar una ruta)
        const [longitude, latitude] = s
          ? await mapa.current!.unproject([s.width / 2, s.height / 2])
          : (await mapa.current!.getViewState()).center;
        return { latitude, longitude };
      },
    }),
    [],
  );

  // Edificio del destino: se busca entre los edificios dibujados en ese punto y se repinta en rosa
  // Se guarda junto con el punto al que pertenece: si cambia el destino, el anterior deja de valer
  const claveDestino = resaltar ? `${resaltar.latitude},${resaltar.longitude}` : null;
  const [hallado, setHallado] = useState<{ clave: string; edificio: GeoJSON.Feature } | null>(null);
  const edificio = hallado && hallado.clave === claveDestino ? hallado.edificio : null;
  const faltaEdificio = !!resaltar && !edificio && vista.zoom >= 15; // más lejos, los mosaicos los juntan
  const buscando = useRef(false);
  const buscarEdificio = useCallback(async () => {
    if (!resaltar || !claveDestino || buscando.current || !mapa.current) return;
    buscando.current = true;
    try {
      const p = await mapa.current.project(lngLat(resaltar));
      const f = await mapa.current.queryRenderedFeatures(p, { layers: CAPA_EDIFICIOS });
      const suyo = edificioEn(f, resaltar);
      if (suyo) setHallado({ clave: claveDestino, edificio: suyo });
    } catch {
      // el destino no está a la vista todavía
    } finally {
      buscando.current = false;
    }
  }, [resaltar, claveDestino]);

  const alto = Number(edificio?.properties?.render_height ?? 12);
  const base = Number(edificio?.properties?.render_min_height ?? 0);

  return (
    <AccionesContexto.Provider value={acciones}>
      <VistaContexto.Provider value={vista}>
      <Map
        ref={mapa}
        style={StyleSheet.absoluteFill}
        mapStyle={estilo}
        logo={false}
        compass={false}
        attribution
        attributionPosition={{ bottom: 6, left: 6 }}
        tintColor={t.textoTer}
        light={{ anchor: 'viewport', color: '#fff4f8', intensity: 0.35, position: [1.4, 200, 35] }}
        onPress={(e) => {
          if (fueMarcador()) return; // el toque era de un marcador
          setFicha(null);
          onPress?.({ longitude: e.nativeEvent.lngLat[0], latitude: e.nativeEvent.lngLat[1] });
        }}
        onLongPress={(e) => onLongPress?.({ longitude: e.nativeEvent.lngLat[0], latitude: e.nativeEvent.lngLat[1] })}
        onRegionWillChange={(e) => {
          if (e.nativeEvent.userInteraction) onGesto?.();
        }}
        onRegionIsChanging={(e) => {
          const { bearing, zoom, userInteraction } = e.nativeEvent;
          if (userInteraction) onGesto?.();
          setVista((v) =>
            Math.abs(v.rumbo - bearing) < 1 && Math.abs(v.zoom - zoom) < 0.05 ? v : { rumbo: bearing, zoom },
          );
        }}
        onRegionDidChange={(e) => {
          setVista({ rumbo: e.nativeEvent.bearing, zoom: e.nativeEvent.zoom });
          onRegionChangeComplete?.(regionDeVista(e.nativeEvent));
          if (faltaEdificio) buscarEdificio();
        }}
        onDidFinishRenderingMapFully={() => {
          if (faltaEdificio) buscarEdificio();
        }}
        onLayout={(e) => {
          tamano.current = e.nativeEvent.layout;
        }}
      >
        <Camera
          ref={camara}
          initialViewState={{ center: lngLat(inicial), zoom: zoomDeRegion(inicial) }}
          maxZoom={20}
        />
        {mostrarUbicacion && <UserLocation animated accuracy heading />}
        {resaltar && edificio && tresD && (
          <GeoJSONSource id="destino-edificio" data={edificio}>
            <Layer
              id="destino-edificio-3d"
              type="fill-extrusion"
              beforeId={RANURA.ruta}
              paint={{
                'fill-extrusion-color': ROSA,
                'fill-extrusion-height': alto + 0.5,
                'fill-extrusion-base': base,
                'fill-extrusion-opacity': 0.95,
              }}
            />
          </GeoJSONSource>
        )}
        {resaltar && edificio && !tresD && (
          <GeoJSONSource id="destino-edificio" data={edificio}>
            <Layer
              id="destino-edificio-plano"
              type="fill"
              beforeId={RANURA.ruta}
              paint={{ 'fill-color': ROSA, 'fill-opacity': 0.75 }}
            />
          </GeoJSONSource>
        )}
        {children}
      </Map>
      {ficha && <FichaMapa ficha={ficha} onCerrar={() => setFicha(null)} />}
      </VistaContexto.Provider>
    </AccionesContexto.Provider>
  );
}
