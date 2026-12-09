// Tus lugares (Casa, Trabajo y los que agregues): la figura en el mapa, el pin para acomodarlos, el
// panel al tocar uno y la hoja para editarlo.

import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { COLORES_LUGAR, esFijo, FIGURAS, type LugarGuardado, NOMBRE_FIJO } from '../datos/lugaresGuardados';
import { Marcador } from '../mapa';
import { type Horario, textoDias, textoHora12 } from '../motor/horarios';
import { formatoDistancia } from '../nav/geometria';
import { Icono } from './iconos';
import { estilosPanel } from './navegacion';
import { elevacion, LETRA, Tema, useEstilos, useTema } from './tema';

// ---------------- Figura ----------------

const ALTO_PATA = 10;

/** La figura del lugar: ficha de color con su ícono y una punta que marca el lugar exacto. */
export function FiguraLugar({ icono, color, tam = 34 }: Pick<LugarGuardado, 'icono' | 'color'> & { tam?: number }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View
        style={{
          width: tam,
          height: tam,
          borderRadius: tam / 2,
          backgroundColor: color,
          borderWidth: 2.5,
          borderColor: '#fff',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icono nombre={icono} tam={tam * 0.53} color="#fff" grosor={2.3} />
      </View>
      <View style={{ width: 3, height: ALTO_PATA, borderRadius: 1.5, backgroundColor: '#fff', marginTop: -1 }} />
    </View>
  );
}

export function MarcadorLugar({ lugar, onPress }: { lugar: LugarGuardado; onPress?: () => void }) {
  return (
    <Marcador coordinate={lugar} title={lugar.nombre} description={lugar.detalle} anchor="bottom" onPress={onPress}>
      <FiguraLugar icono={lugar.icono} color={lugar.color} />
    </Marcador>
  );
}

/** Pin fijo al centro de la pantalla: se acomoda moviendo el mapa. La punta cae justo en el centro. */
export function PinCentral({ lugar }: { lugar: LugarGuardado }) {
  const tam = 44;
  const alto = tam + ALTO_PATA - 1;
  return (
    <View
      style={{ position: 'absolute', top: '50%', left: '50%', width: 0, height: 0, alignItems: 'center', overflow: 'visible' }}
      pointerEvents="none"
    >
      {/* El puntito que marca el lugar exacto */}
      <View
        style={{
          position: 'absolute',
          top: -5,
          left: -5,
          width: 10,
          height: 10,
          borderRadius: 5,
          backgroundColor: lugar.color,
          borderWidth: 2,
          borderColor: '#fff',
        }}
      />
      <View style={{ position: 'absolute', top: -alto, left: -tam / 2, width: tam }}>
        <FiguraLugar icono={lugar.icono} color={lugar.color} tam={tam} />
      </View>
    </View>
  );
}

// ---------------- Paneles ----------------

const pregunta = (l: LugarGuardado) =>
  l.id === 'casa' ? '¿Aquí está tu casa?' : l.id === 'trabajo' ? '¿Aquí está tu trabajo?' : l.nombre ? `¿Aquí está ${l.nombre}?` : '¿Dónde está el lugar?';

/** Acomodar el pin: se mueve el mapa (o se busca la dirección) y se confirma. */
export function PanelUbicar({
  lugar,
  direccion,
  guardando,
  onAqui,
  onCancelar,
}: {
  lugar: LugarGuardado;
  direccion: string | null; // null = todavía no se sabe
  guardando: boolean;
  onAqui: () => void;
  onCancelar: () => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  return (
    <View style={e.panel}>
      <View style={e.agarradera} />
      <Text style={e.titulo} numberOfLines={1}>
        {pregunta(lugar)}
      </Text>
      <Text style={e.detalle}>Mueve el mapa hasta que el puntito quede justo en la entrada, o busca la dirección arriba.</Text>
      <View style={e.direccion}>
        <Icono nombre="pin" tam={16} color={t.acento} />
        <Text style={[e.detalle, { flex: 1, color: t.texto }]} numberOfLines={2}>
          {direccion == null ? 'Buscando la dirección…' : direccion || 'Punto en el mapa'}
        </Text>
      </View>
      <View style={e.fila}>
        <Pressable style={[e.boton, e.botonSecundario, { flex: 1 }]} onPress={onCancelar}>
          <Text style={e.botonTextoSec}>Cancelar</Text>
        </Pressable>
        <Pressable style={[e.boton, { flex: 1.4 }, guardando && { opacity: 0.45 }]} disabled={guardando} onPress={onAqui}>
          <Text style={e.botonTexto}>{guardando ? 'Guardando…' : 'Aquí es'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Lo que sale al tocar uno de tus lugares en el mapa. */
export function PanelLugar({
  lugar,
  distancia,
  onIr,
  onMover,
  onEditar,
  onCerrar,
}: {
  lugar: LugarGuardado;
  distancia: number | null;
  onIr: () => void;
  onMover: () => void;
  onEditar: () => void;
  onCerrar: () => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  return (
    <View style={e.panel}>
      <View style={e.agarradera} />
      <View style={e.fila}>
        <View style={[e.ficha, { backgroundColor: lugar.color }]}>
          <Icono nombre={lugar.icono} tam={21} color="#fff" grosor={2.2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={e.titulo} numberOfLines={1}>
            {lugar.nombre}
          </Text>
          <Text style={e.nota} numberOfLines={2}>
            {[
              distancia != null ? `A ${formatoDistancia(distancia)}` : '',
              lugar.horario?.dias.length ? `llegas ${textoHora12(lugar.horario.min)}, ${textoDias(lugar.horario.dias)}` : '',
              lugar.detalle,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <Pressable onPress={onCerrar} hitSlop={12} style={e.cerrar} accessibilityLabel="Cerrar">
          <Icono nombre="cerrar" tam={16} color={t.textoSec} />
        </Pressable>
      </View>
      <View style={e.fila}>
        <Pressable style={[e.boton, e.botonSecundario, { flex: 1 }]} onPress={onMover}>
          <Text style={e.botonTextoSec}>Mover</Text>
        </Pressable>
        <Pressable style={[e.boton, e.botonSecundario, { flex: 1 }]} onPress={onEditar}>
          <Text style={e.botonTextoSec}>Editar</Text>
        </Pressable>
        <Pressable style={[e.boton, { flex: 1.2 }]} onPress={onIr}>
          <Text style={e.botonTexto}>Ir</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ---------------- Hoja para editar ----------------

export interface PropsHoja {
  nuevo: boolean;
  otros: LugarGuardado[]; // tus demás lugares (de dónde puedes salir)
  onGuardar: (l: LugarGuardado) => void;
  onMover: (l: LugarGuardado) => void;
  onEliminar: () => void;
  onCancelar: () => void;
}

export function HojaLugar({ lugar, ...props }: { lugar: LugarGuardado | null } & PropsHoja) {
  return (
    <Modal visible={!!lugar} animationType="slide" presentationStyle="pageSheet" onRequestClose={props.onCancelar}>
      {lugar && <Formulario key={lugar.id} inicial={lugar} {...props} />}
    </Modal>
  );
}

function Formulario({ inicial, nuevo, otros, onGuardar, onMover, onEliminar, onCancelar }: { inicial: LugarGuardado } & PropsHoja) {
  const t = useTema();
  const e = useEstilos(estilos);
  const [l, setL] = useState(inicial);
  const nombre = l.nombre.trim();
  const limpio = { ...l, nombre };
  const eliminar = () =>
    Alert.alert(`¿Eliminar ${inicial.nombre || 'este lugar'}?`, 'Se quita del mapa y de la búsqueda.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: onEliminar },
    ]);
  // Al elegir la figura se sugiere su nombre, mientras no hayas escrito uno tuyo
  const elegirFigura = (f: (typeof FIGURAS)[number]) =>
    setL((x) => ({
      ...x,
      icono: f.icono,
      nombre: !esFijo(x.id) && (!x.nombre.trim() || FIGURAS.some((y) => y.nombre === x.nombre)) ? f.nombre : x.nombre,
    }));
  return (
    <View style={e.pantalla}>
      <View style={e.encabezado}>
        <Pressable onPress={onCancelar} hitSlop={12}>
          <Text style={e.enlace}>Cancelar</Text>
        </Pressable>
        <Text style={e.titulo}>{nuevo ? 'Nuevo lugar' : 'Editar lugar'}</Text>
        <Pressable
          onPress={() => onGuardar(limpio)}
          disabled={!nombre}
          hitSlop={12}
          style={[e.listo, !nombre && { opacity: 0.4 }]}
        >
          <Text style={e.listoTexto}>Guardar</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={e.contenido} keyboardShouldPersistTaps="handled">
        <View style={[e.fila, { gap: 14 }]}>
          <FiguraLugar icono={l.icono} color={l.color} tam={54} />
          <TextInput
            style={[e.campo, { flex: 1 }]}
            value={l.nombre}
            onChangeText={(x) => setL((y) => ({ ...y, nombre: x }))}
            placeholder={esFijo(l.id) ? NOMBRE_FIJO[l.id] : 'Nombre del lugar'}
            placeholderTextColor={t.textoTer}
            maxLength={30}
            returnKeyType="done"
            keyboardAppearance={t.oscuro ? 'dark' : 'light'}
          />
        </View>

        <Text style={e.seccion}>FIGURA</Text>
        <View style={e.rejilla}>
          {FIGURAS.map((f) => {
            const activa = f.icono === l.icono;
            return (
              <Pressable
                key={f.icono}
                onPress={() => elegirFigura(f)}
                style={[e.casilla, activa && { backgroundColor: l.color }]}
                accessibilityLabel={f.nombre}
              >
                <Icono nombre={f.icono} tam={24} color={activa ? '#fff' : t.textoSec} />
              </Pressable>
            );
          })}
        </View>

        <Text style={e.seccion}>COLOR</Text>
        <View style={e.rejilla}>
          {COLORES_LUGAR.map((c) => (
            <Pressable
              key={c}
              onPress={() => setL((x) => ({ ...x, color: c }))}
              style={[e.aro, c === l.color && { borderColor: t.texto }]}
              accessibilityLabel="Color"
            >
              <View style={[e.muestra, { backgroundColor: c }]} />
            </Pressable>
          ))}
        </View>

        <Text style={e.seccion}>DÓNDE ESTÁ</Text>
        <Pressable style={e.mover} onPress={() => onMover(limpio)}>
          <Icono nombre="pin" tam={20} color={t.acento} />
          <View style={{ flex: 1 }}>
            <Text style={e.moverTexto}>Mover en el mapa</Text>
            <Text style={e.nota} numberOfLines={2}>
              {l.detalle || 'Punto en el mapa'}
            </Text>
          </View>
        </Pressable>

        <Text style={e.seccion}>LLEGAR A TIEMPO</Text>
        <View style={e.tarjeta}>
          <View style={e.fila}>
            <Text style={[e.moverTexto, { flex: 1 }]}>Avisarme cuándo salir</Text>
            <Switch
              value={!!l.horario}
              onValueChange={(v) => setL((x) => ({ ...x, horario: v ? horarioNuevo(x.id, otros) : undefined }))}
              trackColor={{ true: t.acento, false: t.borde }}
            />
          </View>
          {l.horario && (
            <EditorHorario h={l.horario} otros={otros} onCambiar={(horario) => setL((x) => ({ ...x, horario }))} />
          )}
        </View>

        {!nuevo && (
          <Pressable style={[e.fila, { justifyContent: 'center', paddingVertical: 12 }]} onPress={eliminar}>
            <Icono nombre="basura" tam={18} color={t.rojo} />
            <Text style={{ color: t.rojo, fontWeight: '700', fontSize: 16 }}>Eliminar</Text>
          </Pressable>
        )}
        <Text style={[e.nota, { textAlign: 'center' }]}>Tus lugares se guardan solo en este teléfono.</Text>
      </ScrollView>
    </View>
  );
}

// ---------------- Llegar a tiempo ----------------

function horarioNuevo(id: string, otros: LugarGuardado[]): Horario {
  const origen = id === 'casa' ? 'trabajo' : 'casa';
  const desde = otros.some((l) => l.id === origen) ? origen : null;
  return { min: id === 'casa' ? 19 * 60 : 9 * 60, dias: [1, 2, 3, 4, 5], desde, margen: 10 };
}

const DIAS: [number, string][] = [
  [1, 'L'],
  [2, 'M'],
  [3, 'M'],
  [4, 'J'],
  [5, 'V'],
  [6, 'S'],
  [0, 'D'],
];

function EditorHorario({ h, otros, onCambiar }: { h: Horario; otros: LugarGuardado[]; onCambiar: (h: Horario) => void }) {
  const e = useEstilos(estilos);
  const mover = (min: number) => onCambiar({ ...h, min: (h.min + min + 1440) % 1440 });
  // Si se borró el lugar del que salías, queda "donde esté"
  const desde = otros.some((l) => l.id === h.desde) ? h.desde : null;
  return (
    <>
      <Text style={e.nota}>Quiero llegar a las</Text>
      <View style={[e.fila, { gap: 6 }]}>
        <Paso texto="−1 h" onPress={() => mover(-60)} />
        <Paso texto="−5" onPress={() => mover(-5)} />
        <Text style={e.hora} numberOfLines={1} adjustsFontSizeToFit>
          {textoHora12(h.min)}
        </Text>
        <Paso texto="+5" onPress={() => mover(5)} />
        <Paso texto="+1 h" onPress={() => mover(60)} />
      </View>
      <View style={[e.fila, { gap: 4, justifyContent: 'space-between' }]}>
        {DIAS.map(([d, letra]) => (
          <Ficha
            key={d}
            texto={letra}
            activa={h.dias.includes(d)}
            onPress={() => onCambiar({ ...h, dias: h.dias.includes(d) ? h.dias.filter((x) => x !== d) : [...h.dias, d] })}
          />
        ))}
      </View>
      <Text style={e.nota}>Salgo de</Text>
      <View style={[e.rejilla, { gap: 6 }]}>
        {otros.map((l) => (
          <Ficha key={l.id} texto={l.nombre} activa={desde === l.id} onPress={() => onCambiar({ ...h, desde: l.id })} />
        ))}
        <Ficha texto="Donde esté" activa={desde === null} onPress={() => onCambiar({ ...h, desde: null })} />
      </View>
      <Text style={e.nota}>Llegar con tiempo de sobra</Text>
      <View style={[e.rejilla, { gap: 6 }]}>
        {[0, 5, 10, 15, 30].map((m) => (
          <Ficha key={m} texto={m ? `${m} min` : 'Justo'} activa={h.margen === m} onPress={() => onCambiar({ ...h, margen: m })} />
        ))}
      </View>
      <Text style={e.nota}>
        Te llega un aviso 10 min antes de la hora de salir. Cuenta los semáforos y, si abres la app antes, también la lluvia y
        las marchas. No conoce el tráfico en vivo: si sueles toparte con tráfico, deja tiempo de sobra.
      </Text>
    </>
  );
}

function Paso({ texto, onPress }: { texto: string; onPress: () => void }) {
  const e = useEstilos(estilos);
  return (
    <Pressable style={({ pressed }) => [e.paso, pressed && { opacity: 0.6 }]} onPress={onPress}>
      <Text style={e.fichaTexto}>{texto}</Text>
    </Pressable>
  );
}

function Ficha({ texto, activa, onPress }: { texto: string; activa: boolean; onPress: () => void }) {
  const t = useTema();
  const e = useEstilos(estilos);
  return (
    <Pressable style={[e.opcion, activa && { backgroundColor: t.acento }]} onPress={onPress}>
      <Text style={[e.fichaTexto, activa && { color: '#fff' }]} numberOfLines={1}>
        {texto}
      </Text>
    </Pressable>
  );
}

// ---------------- Estilos ----------------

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
  titulo: { fontSize: 20, fontFamily: LETRA.fuerte, color: t.texto },
  detalle: { color: t.textoSec, fontSize: 14 },
  nota: { color: t.textoTer, fontSize: 12 },
  fila: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  direccion: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    backgroundColor: t.fondoSuave,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  ficha: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  cerrar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: t.fondoSuave,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  boton: { backgroundColor: t.acento, borderRadius: 14, paddingVertical: 15, alignItems: 'center' as const },
  botonSecundario: { backgroundColor: t.fondoSuave },
  botonTexto: { color: '#fff', fontWeight: '700' as const, fontSize: 16 },
  botonTextoSec: { color: t.texto, fontWeight: '700' as const, fontSize: 16 },
  pantalla: { flex: 1, backgroundColor: t.fondoApp },
  encabezado: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 10,
  },
  enlace: { color: t.textoSec, fontSize: 16, fontWeight: '600' as const },
  listo: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: t.acentoSuave },
  listoTexto: { color: t.textoAcento, fontWeight: '700' as const, fontSize: 16 },
  contenido: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 48, gap: 12 },
  campo: {
    backgroundColor: t.fondo,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 18,
    color: t.texto,
  },
  seccion: {
    color: t.textoTer,
    fontSize: 12,
    fontWeight: '700' as const,
    letterSpacing: 0.6,
    marginTop: 8,
  },
  rejilla: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  casilla: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: t.fondo,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  aro: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2.5,
    borderColor: 'transparent',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  muestra: { width: 32, height: 32, borderRadius: 16 },
  mover: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    backgroundColor: t.fondo,
    borderRadius: 14,
    padding: 14,
    ...elevacion(t, 2),
  },
  tarjeta: { backgroundColor: t.fondo, borderRadius: 14, padding: 14, gap: 10 },
  hora: { flex: 1, textAlign: 'center' as const, fontSize: 24, fontFamily: LETRA.negra, color: t.texto },
  paso: { backgroundColor: t.fondoSuave, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 12 },
  opcion: {
    minWidth: 38,
    minHeight: 38,
    paddingHorizontal: 11,
    borderRadius: 12,
    backgroundColor: t.fondoSuave,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  fichaTexto: { color: t.texto, fontSize: 13, fontWeight: '700' as const },
  moverTexto: { color: t.texto, fontSize: 16, fontWeight: '600' as const },
});
