// Aviso de privacidad (se abre desde Ajustes).
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { AVISO, CONTACTO, FECHA_AVISO, RESPONSABLE } from '../datos/privacidad';
import { Icono } from './iconos';
import { LETRA, Tema, useEstilos, useTema } from './tema';

export function PantallaPrivacidad({ visible, onCerrar }: { visible: boolean; onCerrar: () => void }) {
  const t = useTema();
  const e = useEstilos(estilos);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onCerrar}>
      <View style={e.pantalla}>
        <View style={e.encabezado}>
          <Text style={e.titulo}>Aviso de privacidad</Text>
          <Pressable onPress={onCerrar} hitSlop={12} accessibilityLabel="Cerrar">
            <Icono nombre="cerrar" tam={20} color={t.textoSec} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={e.contenido}>
          <Text style={e.fecha}>Vigente desde el {FECHA_AVISO}</Text>
          {AVISO.map((s) => (
            <View key={s.titulo} style={{ gap: 6 }}>
              <Text style={e.subtitulo}>{s.titulo}</Text>
              {s.parrafos.map((p) => (
                <Text key={p} style={e.texto}>
                  {p}
                </Text>
              ))}
            </View>
          ))}
          {!!CONTACTO && (
            <View style={{ gap: 6 }}>
              <Text style={e.subtitulo}>Responsable y contacto</Text>
              <Text style={e.texto} selectable>
                {RESPONSABLE} · {CONTACTO}
              </Text>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const estilos = (t: Tema) => ({
  pantalla: { flex: 1, backgroundColor: t.fondoApp },
  encabezado: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    padding: 20,
  },
  titulo: { fontSize: 22, fontFamily: LETRA.negra, color: t.texto },
  contenido: { paddingHorizontal: 20, paddingBottom: 40, gap: 18 },
  fecha: { color: t.textoTer, fontSize: 13 },
  subtitulo: { fontSize: 16, fontFamily: LETRA.fuerte, color: t.acento },
  texto: { fontSize: 15, lineHeight: 22, color: t.textoSec },
});
