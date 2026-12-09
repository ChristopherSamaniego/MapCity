// Tráfico en vivo: tu ruta sobre el mapa de Apple, que pinta el tráfico de este momento. Viene con iOS,
// sin llave ni costo; a cambio, sus datos solo se pueden mostrar en su propio mapa (no en el de MapCity).

import { useRef } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import type { Punto } from '../motor/tipos';
import { Icono } from './iconos';
import { elevacion, LETRA, type Tema, useEstilos, useTema } from './tema';

export const HAY_TRAFICO_VIVO = Platform.OS === 'ios';

export function TraficoVivo({ puntos, nombre, onCerrar }: { puntos: Punto[]; nombre: string; onCerrar: () => void }) {
  const mapa = useRef<MapView>(null);
  const t = useTema();
  const e = useEstilos(estilos);
  const fin = puntos[puntos.length - 1];
  return (
    <Modal visible animationType="slide" onRequestClose={onCerrar}>
      <MapView
        ref={mapa}
        style={StyleSheet.absoluteFill}
        showsTraffic
        showsUserLocation
        pitchEnabled={false}
        // El pie no debe tapar el logotipo ni el aviso legal de Apple
        mapPadding={{ top: 0, right: 0, bottom: 116, left: 0 }}
        onMapReady={() =>
          mapa.current?.fitToCoordinates(puntos, {
            edgePadding: { top: 120, right: 50, bottom: 40, left: 50 },
            animated: false,
          })
        }
      >
        {/* Delgada y translúcida: los colores del tráfico se tienen que ver debajo */}
        <Polyline coordinates={puntos} strokeColor="rgba(26,115,232,0.45)" strokeWidth={4} />
        {fin && <Marker coordinate={fin} title={nombre} />}
      </MapView>
      <Pressable style={e.cerrar} onPress={onCerrar} accessibilityLabel="Cerrar el tráfico en vivo">
        <Icono nombre="cerrar" tam={20} color={t.texto} />
      </Pressable>
      <View style={e.pie}>
        <Text style={e.titulo} numberOfLines={1}>
          Tráfico en vivo hacia {nombre}
        </Text>
        <Text style={e.nota}>Naranja: lento · Rojo: muy lento · Sin color: fluye. Datos de Apple Maps.</Text>
      </View>
    </Modal>
  );
}

const estilos = (t: Tema) => ({
    cerrar: {
      position: 'absolute' as const,
      top: 58,
      right: 14,
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      backgroundColor: t.fondo,
      ...elevacion(t),
    },
    pie: { position: 'absolute' as const, left: 14, right: 14, bottom: 34, borderRadius: 16, padding: 14, backgroundColor: t.fondo, ...elevacion(t) },
    titulo: { fontFamily: LETRA.media, fontSize: 16, color: t.texto },
    nota: { fontSize: 13, color: t.textoSec, marginTop: 2 },
});
