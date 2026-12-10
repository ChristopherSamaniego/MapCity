// Mapa del sistema (Expo Go, y en iPhone el de tráfico en vivo): react-native-maps. Misma forma
// de trabajar que la versión MapLibre; sin el 3D propio (coche 3D y edificio del destino), pero con
// los edificios 3D del mapa del sistema al inclinar la cámara.

import { useImperativeHandle, useRef, useState } from 'react';
import { Dimensions, Platform, StyleSheet } from 'react-native';
import MapView from 'react-native-maps';
import { AccionesContexto, FichaMapa, useFicha, type Vista, VistaContexto } from '../contexto';
import type { MapaProps, Region } from '../tipos';
import { estiloGoogle } from './estilo';

const ANCHO = Dimensions.get('window').width;
/** Zoom de MapLibre (mosaicos de 512 px) para una región: es el que usa el contexto del mapa. */
const zoomDeRegion = (r: Region) => Math.log2(((ANCHO / 256) * 360) / Math.max(r.longitudeDelta, 1e-6)) - 1;

export function Mapa({
  ref,
  initialRegion,
  noche,
  enfoque,
  tresD,
  mostrarUbicacion,
  trafico = false,
  margenAbajo = 0,
  onRegionChangeComplete,
  onGesto,
  onPress,
  onLongPress,
  children,
}: MapaProps) {
  const mapa = useRef<MapView>(null);
  const [inicial] = useState(initialRegion); // solo cuenta al montarse
  const { ficha, setFicha, acciones, fueMarcador } = useFicha();
  const [vista, setVista] = useState<Vista>({ rumbo: 0, zoom: zoomDeRegion(inicial) });
  // Un toque no cuenta como gesto: solo arrastrar más de unos píxeles o usar dos dedos
  const toque = useRef<{ x: number; y: number; avisado: boolean } | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      animateCamera(c, o) {
        mapa.current?.animateCamera(c, { duration: o?.duration ?? 500 });
      },
      animateToRegion(r, duracion = 500) {
        mapa.current?.animateToRegion(r, duracion);
      },
      fitToCoordinates(puntos, o) {
        mapa.current?.fitToCoordinates(puntos, { edgePadding: o?.edgePadding, animated: o?.animated ?? true });
      },
      async getCamera() {
        const c = await mapa.current!.getCamera();
        return { center: c.center, heading: c.heading, pitch: c.pitch, zoom: c.zoom ?? 16, altitude: c.altitude };
      },
      async centroPantalla() {
        return (await mapa.current!.getCamera()).center;
      },
    }),
    [],
  );

  return (
    <AccionesContexto.Provider value={acciones}>
      <VistaContexto.Provider value={vista}>
        <MapView
          ref={mapa}
          style={StyleSheet.absoluteFill}
          onTouchStart={(e) => {
            toque.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, avisado: false };
          }}
          onTouchMove={(e) => {
            const t0 = toque.current;
            if (!t0 || t0.avisado) return;
            const { pageX, pageY, touches } = e.nativeEvent;
            if (touches.length > 1 || Math.hypot(pageX - t0.x, pageY - t0.y) > 12) {
              t0.avisado = true;
              onGesto?.();
            }
          }}
          onPanDrag={() => {
            if (toque.current?.avisado) return;
            toque.current = { x: 0, y: 0, avisado: true };
            onGesto?.();
          }}
          initialRegion={inicial}
          showsUserLocation={mostrarUbicacion}
          showsMyLocationButton={false}
          showsCompass={false}
          showsPointsOfInterests={!enfoque}
          showsBuildings={!enfoque || tresD}
          showsTraffic={trafico}
          legalLabelInsets={margenAbajo ? { top: 0, right: 0, bottom: margenAbajo, left: 10 } : undefined}
          showsIndoors={false}
          toolbarEnabled={false}
          mapType={Platform.OS === 'ios' && enfoque && !trafico ? 'mutedStandard' : 'standard'}
          userInterfaceStyle="dark"
          customMapStyle={Platform.OS === 'android' ? estiloGoogle(noche, enfoque) : undefined}
          onRegionChangeComplete={(r) => {
            onRegionChangeComplete?.(r);
            mapa.current
              ?.getCamera()
              .then((c) => setVista({ rumbo: c.heading ?? 0, zoom: zoomDeRegion(r) }))
              .catch(() => {});
          }}
          onPress={(ev) => {
            // En iOS tocar un marcador también llega aquí
            if ((ev.nativeEvent as { action?: string }).action === 'marker-press' || fueMarcador()) return;
            setFicha(null);
            onPress?.(ev.nativeEvent.coordinate);
          }}
          onLongPress={(ev) => onLongPress?.(ev.nativeEvent.coordinate)}
        >
          {children}
        </MapView>
        {ficha && <FichaMapa ficha={ficha} onCerrar={() => setFicha(null)} />}
      </VistaContexto.Provider>
    </AccionesContexto.Provider>
  );
}
