// Pantalla tras un posible choque: "¿Estás bien?" con cuenta regresiva de 60 s. Si nadie responde, abre la
// llamada al 911 (el teléfono no permite llamar sin que alguien confirme) y deja a la vista los botones
// para que tú o alguien que te ayude pueda llamar o avisar a tu contacto con tu ubicación.

import { useEffect, useRef, useState } from 'react';
import { Linking, Modal, Platform, Pressable, Text, View } from 'react-native';
import * as Speech from 'expo-speech';
import { Punto } from '../motor/tipos';

const SEGUNDOS = 60;

const mapa = (p: Punto) => `https://www.google.com/maps/search/?api=1&query=${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`;

export function smsEmergencia(contacto: string, p: Punto | null) {
  const cuerpo = `MapCity: posible choque. Puede que necesite ayuda.${p ? ` Mi ubicación: ${mapa(p)}` : ''}`;
  const sep = Platform.OS === 'ios' ? '&' : '?';
  return `sms:${contacto}${sep}body=${encodeURIComponent(cuerpo)}`;
}

export function AvisoChoque({
  desde,
  posicion,
  contacto,
  onBien,
}: {
  desde: number | null; // cuándo se detectó (null = no hay aviso)
  posicion: Punto | null;
  contacto: string | null;
  onBien: () => void;
}) {
  const visible = desde != null;
  const [ahora, setAhora] = useState(() => Date.now());
  const llamado = useRef<number | null>(null);

  useEffect(() => {
    if (desde == null) return;
    Speech.speak('Detecté un golpe fuerte. ¿Estás bien? Toca la pantalla si estás bien.', { language: 'es-MX' });
    const id = setInterval(() => {
      const t = Date.now();
      setAhora(t);
      if (t - desde >= SEGUNDOS * 1000 && llamado.current !== desde) {
        llamado.current = desde;
        Speech.speak('No hubo respuesta. Abriendo la llamada al nueve uno uno.', { language: 'es-MX' });
        Linking.openURL('tel:911').catch(() => undefined);
      }
    }, 1000);
    return () => {
      clearInterval(id);
      Speech.stop();
    };
  }, [desde]);

  const quedan = desde == null ? SEGUNDOS : Math.max(0, SEGUNDOS - Math.floor((Math.max(ahora, desde) - desde) / 1000));
  const emergencia = visible && quedan === 0;

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onBien}>
      <View style={{ flex: 1, backgroundColor: '#8f1d18', padding: 24, paddingTop: 70, gap: 16 }}>
        <Text style={{ color: '#fff', fontSize: 30, fontWeight: '800' }}>
          {emergencia ? 'Emergencia' : '¿Estás bien?'}
        </Text>
        <Text style={{ color: '#ffd9d6', fontSize: 17 }}>
          {emergencia
            ? 'Si alguien te está ayudando: llamen al 911 o avisen a su contacto con los botones de abajo.'
            : `Detecté un golpe muy fuerte y el auto se detuvo. Si no respondes, en ${quedan} s se abre la llamada al 911.`}
        </Text>
        <View style={{ flex: 1 }} />
        {!emergencia && (
          <Pressable
            onPress={onBien}
            style={{ backgroundColor: '#fff', borderRadius: 18, paddingVertical: 22, alignItems: 'center' }}
          >
            <Text style={{ color: '#8f1d18', fontSize: 22, fontWeight: '800' }}>Estoy bien</Text>
          </Pressable>
        )}
        <Pressable
          onPress={() => Linking.openURL('tel:911').catch(() => undefined)}
          style={{ backgroundColor: '#d6453c', borderRadius: 18, paddingVertical: 18, alignItems: 'center' }}
        >
          <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>Llamar al 911</Text>
        </Pressable>
        {!!contacto && (
          <Pressable
            onPress={() => Linking.openURL(smsEmergencia(contacto, posicion)).catch(() => undefined)}
            style={{ backgroundColor: '#b3261e', borderRadius: 18, paddingVertical: 16, alignItems: 'center' }}
          >
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>Avisar a mi contacto ({contacto})</Text>
          </Pressable>
        )}
        {emergencia && (
          <Pressable onPress={onBien} style={{ paddingVertical: 14, alignItems: 'center' }}>
            <Text style={{ color: '#ffd9d6', fontSize: 16, fontWeight: '700' }}>Cerrar (estoy bien)</Text>
          </Pressable>
        )}
      </View>
    </Modal>
  );
}
