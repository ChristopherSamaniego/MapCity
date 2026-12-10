// Verificentros en el mapa: el panel de abajo con los más cercanos (o el que tocaste) para ir a uno.

import { Pressable, Text, View } from 'react-native';
import { abrir, LIGAS } from '../datos/ligas';
import type { Verificentro } from '../datos/verificentros';
import { Icono } from './iconos';
import { estilosPanel } from './navegacion';
import { LETRA, type Tema, useEstilos, useTema } from './tema';

const lejos = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

export function PanelVerificentros({
  cercanos,
  elegido,
  onElegir,
  onIr,
  onCerrar,
}: {
  cercanos: { lugar: Verificentro; distancia: number }[]; // del más cercano al más lejano
  elegido: Verificentro | null; // el que tocaste en el mapa
  onElegir: (v: Verificentro | null) => void;
  onIr: (v: Verificentro) => void;
  onCerrar: () => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  const suyo = elegido && cercanos.find((c) => c.lugar.id === elegido.id);
  return (
    <View style={e.panel}>
      <View style={e.agarradera} />
      <View style={e.fila}>
        {suyo && (
          <Pressable onPress={() => onElegir(null)} hitSlop={12} style={e.redondo} accessibilityLabel="Volver a los más cercanos">
            <Icono nombre="historial" tam={17} color={t.textoSec} />
          </Pressable>
        )}
        <Text style={[e.titulo, { flex: 1 }]} numberOfLines={1}>
          {suyo ? suyo.lugar.nombre : 'Verificentros cerca'}
        </Text>
        <Pressable onPress={onCerrar} hitSlop={12} style={e.redondo} accessibilityLabel="Quitar los verificentros del mapa">
          <Icono nombre="cerrar" tam={16} color={t.textoSec} />
        </Pressable>
      </View>
      {suyo ? (
        <>
          <Text style={e.detalle}>{suyo.lugar.direccion}</Text>
          <Text style={e.nota}>
            A {lejos(suyo.distancia)} ·{' '}
            {suyo.lugar.edomex ? 'para placas del Estado de México' : 'para placas de la CDMX'}
          </Text>
          <Pressable style={e.boton} onPress={() => onIr(suyo.lugar)}>
            <Text style={e.botonTexto}>Ir aquí</Text>
          </Pressable>
        </>
      ) : (
        cercanos.slice(0, 3).map(({ lugar, distancia }) => (
          <Pressable key={lugar.id} style={e.renglon} onPress={() => onElegir(lugar)}>
            <View style={{ flex: 1 }}>
              <Text style={e.etiqueta} numberOfLines={1}>
                {lugar.nombre}
                {lugar.edomex ? ' · Edomex' : ''}
              </Text>
              <Text style={e.nota} numberOfLines={1}>
                {lugar.direccion}
              </Text>
            </View>
            <Text style={e.distancia}>{lejos(distancia)}</Text>
          </Pressable>
        ))
      )}
      <Pressable onPress={() => abrir(LIGAS.citasVerificacion)} hitSlop={8}>
        <Text style={e.cita}>Se verifica con cita: sacarla para la CDMX</Text>
      </Pressable>
    </View>
  );
}

const estilos = (t: Tema) => ({
  panel: estilosPanel(t),
  agarradera: {
    alignSelf: 'center' as const,
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: t.borde,
    marginBottom: 2,
  },
  fila: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  titulo: { fontSize: 20, fontFamily: LETRA.fuerte, color: t.texto },
  redondo: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: t.fondoSuave,
  },
  renglon: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
    backgroundColor: t.fondoSuave,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  etiqueta: { fontWeight: '600' as const, color: t.texto, fontSize: 15 },
  detalle: { color: t.textoSec, fontSize: 14 },
  nota: { color: t.textoTer, fontSize: 12 },
  distancia: { color: t.textoSec, fontSize: 14, fontWeight: '700' as const },
  cita: { color: t.textoAcento, fontSize: 13, fontWeight: '600' as const, textAlign: 'center' as const, paddingVertical: 4 },
  boton: { backgroundColor: t.acento, borderRadius: 14, paddingVertical: 15, alignItems: 'center' as const },
  botonTexto: { color: '#fff', fontWeight: '700' as const, fontSize: 16 },
});
