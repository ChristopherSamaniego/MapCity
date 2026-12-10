// Primera vez: qué hace MapCity y qué datos usa, antes de pedir la ubicación.
// Si niegas la ubicación: qué deja de funcionar y cómo activarla en Ajustes.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Icono, NombreIcono } from './iconos';
import { elevacion, LETRA, Tema, useEstilos, useTema } from './tema';

const K = 'mapcity:bienvenida:v1';

export const bienvenidaVista = async () => (await AsyncStorage.getItem(K).catch(() => null)) === '1';
export const marcarBienvenida = () => AsyncStorage.setItem(K, '1').catch(() => undefined);

const PUNTOS: { icono: NombreIcono; titulo: string; texto: string }[] = [
  {
    icono: 'semaforo',
    titulo: 'Cuánto falta para el verde',
    texto: 'Aprende los tiempos de los semáforos con los conductores que pasan. Tú no tienes que reportar nada.',
  },
  {
    icono: 'ubicar',
    titulo: 'Mide solo, con el GPS',
    texto: 'Al manejar, nota cuándo te detienes y arrancas frente a un semáforo. Nunca guarda tus recorridos.',
  },
  {
    icono: 'listo',
    titulo: 'Anónimo',
    texto:
      'Sin cuenta ni nombre. Al servidor solo sube qué tan rápido avanza cada calle, los baches y, en cada semáforo, el sentido, la hora y la espera. Nunca desde dónde sales ni a dónde llegas: tus lugares y viajes se quedan en tu teléfono.',
  },
  {
    icono: 'alerta',
    titulo: 'Avisos del camino',
    texto: 'Cámaras, cruces peligrosos, marchas, tianguis, encharcamientos y Hoy No Circula.',
  },
];

export function PantallaBienvenida({ visible, onContinuar }: { visible: boolean; onContinuar: () => void }) {
  const t = useTema();
  const e = useEstilos(estilos);
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onContinuar}>
      <View style={e.pantalla}>
        <ScrollView contentContainerStyle={e.contenido}>
          <Text style={e.marca}>MapCity</Text>
          <Text style={e.lema}>Maneja en la CDMX sabiendo qué viene.</Text>
          {PUNTOS.map((p) => (
            <View key={p.titulo} style={e.punto}>
              <View style={e.puntoIcono}>
                <Icono nombre={p.icono} tam={22} color={t.acento} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={e.puntoTitulo}>{p.titulo}</Text>
                <Text style={e.puntoTexto}>{p.texto}</Text>
              </View>
            </View>
          ))}
          <Text style={e.nota}>
            MapCity usa tu ubicación para guiarte y para medir semáforos y tráfico, también cuando la app está cerrada o no
            la estás usando, pero solo mientras esté activo el modo manejo. Puedes cambiarlo cuando quieras en los ajustes
            del teléfono. El aviso de privacidad completo está en Ajustes.
          </Text>
        </ScrollView>
        <Pressable style={({ pressed }) => [e.boton, pressed && { opacity: 0.8 }]} onPress={onContinuar}>
          <Text style={e.botonTexto}>Continuar</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

/** Tarjeta cuando la ubicación está negada: la app sigue sirviendo para ver el mapa. */
export function AvisoPermiso({ onCerrar }: { onCerrar: () => void }) {
  const t = useTema();
  const e = useEstilos(estilos);
  return (
    <View style={e.capa} pointerEvents="box-none">
      <View style={[e.tarjeta, elevacion(t, 10)]}>
        <Icono nombre="ubicar" tam={28} color={t.acento} />
        <Text style={e.puntoTitulo}>MapCity no tiene tu ubicación</Text>
        <Text style={e.puntoTexto}>
          Sin ella no puede guiarte, medir semáforos ni avisarte de lo que viene. Puedes seguir viendo el mapa, buscar
          lugares y los tiempos de los semáforos.
        </Text>
        <Pressable
          style={({ pressed }) => [e.boton, { alignSelf: 'stretch', margin: 0 }, pressed && { opacity: 0.8 }]}
          onPress={() => Linking.openSettings().catch(() => undefined)}
        >
          <Text style={e.botonTexto}>Activar en Ajustes</Text>
        </Pressable>
        <Pressable onPress={onCerrar} hitSlop={10}>
          <Text style={e.ahoraNo}>Ahora no</Text>
        </Pressable>
      </View>
    </View>
  );
}

const estilos = (t: Tema) => ({
  pantalla: { flex: 1, backgroundColor: t.fondo, paddingTop: 60, paddingBottom: 34 },
  contenido: { paddingHorizontal: 24, gap: 18, paddingBottom: 20 },
  marca: { fontSize: 34, fontFamily: LETRA.negra, color: t.acento },
  lema: { fontSize: 18, fontFamily: LETRA.fuerte, color: t.texto, marginBottom: 6 },
  punto: { flexDirection: 'row' as const, gap: 14, alignItems: 'flex-start' as const },
  puntoIcono: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: t.acentoSuave,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  puntoTitulo: { fontSize: 16, fontFamily: LETRA.fuerte, color: t.texto },
  puntoTexto: { fontSize: 14, color: t.textoSec, marginTop: 2, lineHeight: 20 },
  nota: { fontSize: 12, color: t.textoTer, lineHeight: 17 },
  boton: {
    backgroundColor: t.acento,
    borderRadius: 14,
    paddingVertical: 15,
    marginHorizontal: 24,
    alignItems: 'center' as const,
  },
  botonTexto: { color: '#fff', fontWeight: '700' as const, fontSize: 16 },
  capa: {
    position: 'absolute' as const,
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center' as const,
    padding: 24,
  },
  tarjeta: {
    backgroundColor: t.fondo,
    borderRadius: 20,
    padding: 22,
    gap: 12,
    alignItems: 'center' as const,
  },
  ahoraNo: { color: t.textoSec, fontWeight: '600' as const, fontSize: 15, paddingTop: 2 },
});
