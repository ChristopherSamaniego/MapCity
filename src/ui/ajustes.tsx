// Pantalla de ajustes: lo que se configura una vez (voz, avisos, placa) y la información de los
// datos. Así el panel principal queda libre para lo que importa al salir: a dónde vas.

import { ReactNode, useState } from 'react';
import { Modal, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { Ajustes, ModoVoz } from '../datos/almacen';
import { NOMBRE_COMBUSTIBLE } from '../datos/servicios';
import { Holograma } from '../motor/hoyNoCircula';
import type { Mantenimiento } from '../motor/mantenimiento';
import { ENGOMADO, textoPeriodos } from '../motor/tramites';
import { PERIODO_ROBOS } from '../datos/robos';
import { abrir, LIGAS } from '../datos/ligas';
import { SeccionMantenimiento } from './mantenimiento';
import { Semaforito } from './navegacion';
import { PantallaPrivacidad } from './privacidad';
import { HAY_TRAFICO, MAPA_PROPIO } from '../mapa';
import { COLORES_COCHE, CocheVista, DISENOS, disenoConColor } from '../mapa/disenos';
import { APRENDIENDO } from '../principal/constantes';
import { Icono, NombreIcono } from './iconos';
import { FASES, LETRA, SIN_DATOS, Tema, useEstilos, useTema } from './tema';

export interface InfoDatos {
  semaforos: number;
  descubiertos: number;
  conTiempos: number;
  aprendiendo: number;
  propias: number;
  deOtros: number | null; // null = sin servidor
}

export function PantallaAjustes({
  visible,
  ajustes,
  info,
  semana,
  mantenimiento,
  onMantenimiento,
  onVerificentros,
  onBorrarRecientes,
  onCambiar,
  onCerrar,
}: {
  visible: boolean;
  ajustes: Ajustes;
  info: InfoDatos;
  semana: string | null; // resumen de los últimos 7 días
  mantenimiento: Mantenimiento;
  onMantenimiento: (cambio: (m: Mantenimiento) => Mantenimiento) => void;
  onVerificentros: () => void; // verlos en el mapa
  onBorrarRecientes: () => void;
  onCambiar: (c: Partial<Ajustes>) => void;
  onCerrar: () => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  const [verPrivacidad, setVerPrivacidad] = useState(false);
  const interruptor = (clave: keyof Ajustes, titulo: string, nota?: string) => (
    <View style={e.opcion}>
      <View style={{ flex: 1 }}>
        <Text style={e.etiqueta}>{titulo}</Text>
        {!!nota && <Text style={e.nota}>{nota}</Text>}
      </View>
      <Switch
        value={!!ajustes[clave]}
        onValueChange={(v) => onCambiar({ [clave]: v })}
        trackColor={{ true: t.acento, false: t.borde }}
      />
    </View>
  );
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onCerrar}>
      <View style={e.pantalla}>
        <View style={e.encabezado}>
          <Text style={e.titulo}>Ajustes</Text>
          <Pressable onPress={onCerrar} hitSlop={12} style={e.listo}>
            <Text style={e.listoTexto}>Listo</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={e.contenido} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <Seccion titulo="Mi auto · Hoy No Circula">
            <Text style={e.nota}>Manejas</Text>
            <View style={e.chips}>
              <Chip
                icono="coche"
                texto="Auto"
                activo={ajustes.vehiculo === 'auto'}
                onPress={() => onCambiar({ vehiculo: 'auto' })}
              />
              <Chip
                icono="moto"
                texto="Moto"
                activo={ajustes.vehiculo === 'moto'}
                onPress={() => onCambiar({ vehiculo: 'moto' })}
              />
            </View>
            {ajustes.vehiculo === 'moto' && (
              <Text style={e.nota}>
                Modo moto: avisos de baches, topes y encharcamientos más tempranos, y rutas con menos baches. Las rutas
                siguen siendo las de auto.
              </Text>
            )}
            <Text style={[e.nota, { marginTop: 6 }]}>Último número de tu placa</Text>
            <View style={e.chips}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                <Chip key={d} texto={String(d)} activo={ajustes.placa === d} onPress={() => onCambiar({ placa: d })} />
              ))}
            </View>
            <Text style={[e.nota, { marginTop: 6 }]}>Holograma de verificación</Text>
            <View style={e.chips}>
              {(['00', '0', '1', '2', 'exento'] as Holograma[]).map((h) => (
                <Chip
                  key={h}
                  texto={h === 'exento' ? 'Exento / eléctrico' : h}
                  activo={ajustes.holograma === h}
                  onPress={() => onCambiar({ holograma: h })}
                />
              ))}
            </View>
            <Text style={e.nota}>La contingencia ambiental se revisa sola en los boletines de la CAMe.</Text>
            {ajustes.placa != null && ajustes.holograma !== 'exento' && (
              <Text style={e.detalle}>
                Verificas en {textoPeriodos(ajustes.placa)} (engomado {ENGOMADO[ajustes.placa]}). Te recordamos en el
                panel.
              </Text>
            )}
            {ajustes.placa != null &&
              interruptor(
                'avisoNoche',
                'Avisarme si no circulo',
                'Notificación la noche anterior (20:30), esa mañana (6:30) y cuando la app vea que cambió la contingencia; también al empezar tu periodo de verificación',
              )}
            <Text style={[e.nota, { marginTop: 6 }]}>Combustible que cargas</Text>
            <View style={e.chips}>
              {(['regular', 'premium', 'diesel'] as const).map((c) => (
                <Chip
                  key={c}
                  texto={NOMBRE_COMBUSTIBLE[c]}
                  activo={ajustes.combustible === c}
                  onPress={() => onCambiar({ combustible: c })}
                />
              ))}
            </View>
            <Text style={[e.nota, { marginTop: 6 }]}>Rendimiento (km por litro), para estimar lo que gastas</Text>
            <View style={e.chips}>
              {(ajustes.vehiculo === 'moto' ? [20, 25, 30, 35, 40, 50] : [6, 8, 10, 12, 14, 16, 18, 22]).map((k) => (
                <Chip key={k} texto={String(k)} activo={ajustes.rendimiento === k} onPress={() => onCambiar({ rendimiento: k })} />
              ))}
            </View>
          </Seccion>

          <Seccion titulo="Mantenimiento">
            <SeccionMantenimiento m={mantenimiento} vehiculo={ajustes.vehiculo} onCambiar={onMantenimiento} />
          </Seccion>

          <Seccion titulo="Trámites">
            <Liga icono="pin" texto="Verificentros cerca de ti, en el mapa" onPress={onVerificentros} />
            <Liga icono="calendario" texto="Citas de verificación (SEDEMA)" onPress={() => abrir(LIGAS.citasVerificacion)} />
            <Liga icono="tarjeta" texto="Multas y adeudos de tu placa (Finanzas)" onPress={() => abrir(LIGAS.adeudos)} />
            <Liga icono="camara" texto="Fotocívicas: tus puntos (con Llave CDMX)" onPress={() => abrir(LIGAS.fotocivicas)} />
            <Text style={e.nota}>Los demás abren las páginas oficiales del gobierno de la CDMX; MapCity no ve tus datos.</Text>
          </Seccion>

          {!!semana && (
            <Seccion titulo="Tus últimos 7 días">
              <Text style={e.detalle}>{semana}</Text>
              <Text style={e.nota}>Calculado solo en tu teléfono con los viajes que mediste.</Text>
            </Seccion>
          )}

          <Seccion titulo="Tu coche en el mapa">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {DISENOS.map((d) => {
                const activo = ajustes.cocheDiseno === d.id;
                return (
                  <Pressable
                    key={d.id}
                    onPress={() => onCambiar({ cocheDiseno: d.id })}
                    style={[e.disenoCoche, activo && { borderColor: t.acento, backgroundColor: t.acentoSuave }]}
                    accessibilityLabel={`Coche ${d.nombre}`}
                  >
                    <CocheVista diseno={d.id} color={ajustes.cocheColor} tam={58} />
                    <Text style={[e.disenoNombre, activo && { color: t.textoAcento }]}>{d.nombre}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {disenoConColor(ajustes.cocheDiseno) ? (
              <View style={e.colores}>
                {COLORES_COCHE.map((c) => (
                  <Pressable
                    key={c.color}
                    onPress={() => onCambiar({ cocheColor: c.color })}
                    hitSlop={4}
                    accessibilityLabel={c.nombre}
                    style={[e.colorAro, ajustes.cocheColor === c.color && { borderColor: t.texto }]}
                  >
                    <View style={[e.colorMuestra, { backgroundColor: c.color }]} />
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text style={e.nota}>El taxi lleva sus colores: blanco y rosa, como los de la Ciudad de México.</Text>
            )}
            <Text style={e.nota}>
              {MAPA_PROPIO
                ? 'Con la vista 3D, tu coche se ve en 3D mientras manejas.'
                : 'En Expo Go tu coche se ve desde arriba; en la app compilada se ve en 3D.'}
            </Text>
          </Seccion>

          <Seccion titulo="Voz">
            <View style={e.segmentos}>
              {MODOS_VOZ.map((m) => (
                <Pressable
                  key={m.modo}
                  onPress={() => onCambiar({ modoVoz: m.modo })}
                  style={[e.segmento, ajustes.modoVoz === m.modo && e.segmentoActivo]}
                >
                  <Icono nombre={m.icono} tam={20} color={ajustes.modoVoz === m.modo ? '#fff' : t.textoSec} />
                  <Text style={[e.segmentoTexto, ajustes.modoVoz === m.modo && { color: '#fff' }]}>{m.titulo}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={e.nota}>{MODOS_VOZ.find((m) => m.modo === ajustes.modoVoz)?.nota}</Text>
            {interruptor('voz', 'Tiempo de los semáforos', 'Ej. "Rojo, cambia en unos 30 segundos"')}
            {interruptor(
              'arranque',
              'Avisar cuando cambie a verde',
              'Si sigues detenido en el semáforo. Solo con tiempos confiables',
            )}
          </Seccion>

          <Seccion titulo="Avisos al manejar">
            {interruptor('camaras', 'Cámaras de fotocívicas')}
            {interruptor('peligro', 'Cruces peligrosos y semáforos apagados')}
            {interruptor('velocidad', 'Si rebaso el límite', 'Incluye zonas escolares')}
            {interruptor('camino', 'Topes, tianguis, marchas y encharcamientos', 'Los encharcamientos solo si está lloviendo')}
            {interruptor(
              'baches',
              'Baches',
              'Detecta golpes con el sensor de movimiento y avisa de los que varios conductores ya confirmaron. Anónimo',
            )}
            {interruptor(
              'flujo',
              'Ayudar a medir el tráfico',
              'Comparte qué tan rápido avanza cada calle. Anónimo: sin tus recorridos, ni de dónde sales o a dónde llegas',
            )}
            {interruptor(
              'robos',
              'Zonas con robos a automovilistas',
              `Avisa de noche para subir ventanas. Carpetas de la FGJ CDMX ${PERIODO_ROBOS}`,
            )}
          </Seccion>

          <Seccion titulo="Seguridad">
            {interruptor(
              'choque',
              'Detectar un posible choque',
              'Si hay un golpe muy fuerte y el auto queda detenido, pregunta si estás bien y, si no respondes en 60 s, abre la llamada al 911',
            )}
            <Text style={e.nota}>Contacto de emergencia (recibe un SMS con tu ubicación)</Text>
            <TextInput
              style={e.campo}
              value={ajustes.contacto ?? ''}
              onChangeText={(x) => onCambiar({ contacto: x.replace(/[^\d+]/g, '').slice(0, 15) || null })}
              placeholder="Teléfono a 10 dígitos"
              placeholderTextColor={t.textoTer}
              keyboardType="phone-pad"
            />
          </Seccion>

          <Seccion titulo="General">
            {interruptor(
              'frecuentes',
              'Viajes de siempre',
              'Recuerda en tu teléfono a dónde sueles ir y a qué hora, para sugerirte la ruta y avisarte cuándo salir. Apagarlo borra lo guardado',
            )}
            {interruptor('autoManejo', 'Activar solo al manejar', 'Con la app abierta, detecta que vas en coche')}
            {interruptor('noche', 'Más oscuro de noche', 'Baja un tono el mapa y los paneles para no deslumbrar')}
            {interruptor(
              'vista3d',
              'Vista 3D al manejar',
              'Mapa inclinado con edificios; apágala para ver las calles planas',
            )}
            {interruptor(
              'calles',
              'Tráfico de MapCity',
              'Pinta en las calles lo que miden los teléfonos con la app: verde fluye, ámbar va lento, rojo muy lento. Más fuerte lo de este momento; más tenue lo de siempre a esta hora',
            )}
            {HAY_TRAFICO &&
              interruptor(
                'trafico',
                'Tráfico de Apple en vivo',
                'Pinta en el mapa dónde está lento ahora. El fondo pasa a ser el de Apple, que es quien da el tráfico',
              )}
          </Seccion>

          <Seccion titulo="Qué significa cada marca">
            <View style={e.leyenda}>
              <Marca color={SIN_DATOS} texto="Semáforo sin datos" />
              <Marca color={APRENDIENDO} texto="Aprendiendo sus tiempos" />
              <Marca color={t.acento} texto="Con tiempos estimados" />
              <Marca color={FASES.verde} texto="En verde ahora" />
              <Marca color={FASES.rojo} texto="En rojo ahora" />
              <Marca color={SIN_DATOS} borde={t.morado} texto="Descubierto por MapCity" />
              <Marca color={SIN_DATOS} borde={FASES.amarillo} texto="Posiblemente apagado" />
              <Marca icono="camara" color={t.ambar} texto="Cámara de fotocívicas" />
              <Marca icono="alerta" color={t.rojo} texto="Cruce con muchos accidentes" />
              <Marca icono="tianguis" color={t.ambar} texto="Tianguis puesto hoy" />
              <Marca icono="marcha" color={t.morado} texto="Marcha o concentración hoy (agenda SSC)" />
              <Marca icono="bici" color={t.morado} texto="Rodada ciclista" />
              <Marca icono="boleto" color={t.morado} texto="Evento masivo (concierto, partido)" />
              <Marca icono="bache" color={t.ambar} texto="Bache confirmado por varios conductores" />
              <Marca icono="coche" color={t.acento} texto="Donde dejaste tu auto" />
              <Marca icono="gasolina" color={t.verde} texto="Gasolinera con tu precio (verde: de las más baratas)" />
              <Marca icono="parking" color={t.textoSec} texto="Estacionamiento cerca del destino" />
            </View>
          </Seccion>

          <Seccion titulo="Datos">
            <Text style={e.detalle}>
              {info.semaforos.toLocaleString('es-MX')} semáforos en el mapa
              {info.descubiertos ? ` + ${info.descubiertos} descubiertos por la app` : ''} · {info.conTiempos} con
              tiempos estimados y {info.aprendiendo} aprendiendo
            </Text>
            <Text style={e.detalle}>
              {info.propias} mediciones tuyas
              {info.deOtros == null ? ' · sin servidor' : ` · ${info.deOtros} de otros conductores`}
            </Text>
            <Text style={e.nota}>
              MapCity mide de forma pasiva con el GPS cuándo te detienes y arrancas frente a un semáforo. No guarda tus
              recorridos: solo el semáforo, el sentido, la hora y la espera. Los baches se suben como puntos sueltos, sin
              ruta; tus lugares, tus viajes de siempre (destino y hora) y dónde dejaste tu auto se quedan solo en tu
              teléfono. Para saber la dirección de un pin o de una calle con número se usa el servicio de mapas del
              teléfono (Apple o Google).
            </Text>
            <Liga icono="robo" texto="Aviso de privacidad" onPress={() => setVerPrivacidad(true)} />
            <Liga icono="brujula" texto="Corregir un error del mapa (OpenStreetMap)" onPress={() => abrir(LIGAS.corregirMapa)} />
            <Pressable onPress={onBorrarRecientes} hitSlop={8}>
              <Text style={[e.nota, { color: t.textoAcento, paddingVertical: 4 }]}>Borrar búsquedas recientes</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
              <Semaforito fase="verde" chico />
              <Text style={[e.nota, { flex: 1 }]}>
                Rutas: OSRM y FOSSGIS, con datos de OpenStreetMap · Lugares: Photon (komoot) ·
                Semáforos, topes y señales © colaboradores de OpenStreetMap (ODbL) y Mapillary (CC BY-SA) · Fotocívicas,
                hechos de tránsito, límites de velocidad, tianguis, encharcamientos, escuelas, estacionamientos y
                parquímetros: Datos Abiertos CDMX (CC BY 4.0) · Precios de gasolina: CRE · Clima: Open-Meteo (CC BY 4.0) · Marchas y eventos: agenda diaria de la SSC CDMX · Robos: carpetas de investigación FGJ CDMX (CC BY 4.0)
              </Text>
            </View>
          </Seccion>
        </ScrollView>
      </View>
      <PantallaPrivacidad visible={verPrivacidad} onCerrar={() => setVerPrivacidad(false)} />
    </Modal>
  );
}

const MODOS_VOZ: { modo: ModoVoz; titulo: string; icono: NombreIcono; nota: string }[] = [
  { modo: 'silencio', titulo: 'Silencio', icono: 'silencio', nota: 'No habla. Todo se ve en pantalla.' },
  {
    modo: 'alertas',
    titulo: 'Solo alertas',
    icono: 'alertaVoz',
    nota: 'Solo peligros, cámaras y velocidad. Sin indicaciones de ruta.',
  },
  {
    modo: 'todo',
    titulo: 'Todo',
    icono: 'voz',
    nota: 'Indicaciones de ruta, peligros y lo del camino (topes, tianguis, marchas).',
  },
];

function Liga({ icono, texto, onPress }: { icono: NombreIcono; texto: string; onPress: () => void }) {
  const t = useTema();
  const e = useEstilos(estilos);
  return (
    <Pressable
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }, pressed && { opacity: 0.6 }]}
      onPress={onPress}
      accessibilityRole="link"
    >
      <Icono nombre={icono} tam={18} color={t.acento} />
      <Text style={[e.etiqueta, { flex: 1 }]}>{texto}</Text>
      <Text style={[e.nota, { fontSize: 16 }]}>›</Text>
    </Pressable>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  const e = useEstilos(estilos);
  return (
    <View style={{ gap: 6 }}>
      <Text style={e.seccionTitulo}>{titulo.toUpperCase()}</Text>
      <View style={e.tarjeta}>{children}</View>
    </View>
  );
}

function Chip({
  texto,
  activo,
  onPress,
  icono,
}: {
  texto: string;
  activo: boolean;
  onPress: () => void;
  icono?: NombreIcono;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  return (
    <Pressable onPress={onPress} style={[e.chip, activo && e.chipActivo]}>
      {icono && <Icono nombre={icono} tam={16} color={activo ? '#fff' : t.textoSec} />}
      <Text style={[e.chipTexto, activo && { color: '#fff' }]}>{texto}</Text>
    </Pressable>
  );
}

function Marca({
  color,
  borde,
  icono,
  texto,
}: {
  color?: string;
  borde?: string;
  icono?: NombreIcono;
  texto: string;
}) {
  const e = useEstilos(estilos);
  return (
    <View style={e.marca}>
      {icono ? (
        <Icono nombre={icono} tam={16} color={color} />
      ) : (
        <View style={[e.punto, { backgroundColor: color }, borde && { borderColor: borde, borderWidth: 3 }]} />
      )}
      <Text style={e.detalle}>{texto}</Text>
    </View>
  );
}

const estilos = (t: Tema) => ({
  pantalla: { flex: 1, backgroundColor: t.fondoApp },
  encabezado: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 10,
  },
  titulo: { fontSize: 30, fontFamily: LETRA.negra, color: t.texto, letterSpacing: -0.5 },
  listo: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: t.acentoSuave },
  listoTexto: { color: t.textoAcento, fontWeight: '700' as const, fontSize: 16 },
  contenido: { paddingHorizontal: 16, paddingBottom: 48, gap: 18 },
  seccionTitulo: { color: t.textoTer, fontSize: 12, fontWeight: '700' as const, letterSpacing: 0.6, marginLeft: 4 },
  tarjeta: { backgroundColor: t.fondo, borderRadius: 16, padding: 14, gap: 10 },
  opcion: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 36 },
  etiqueta: { fontWeight: '600' as const, color: t.texto, fontSize: 15 },
  detalle: { color: t.textoSec, fontSize: 14 },
  nota: { color: t.textoTer, fontSize: 12 },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6 },
  chip: {
    minWidth: 38,
    flexDirection: 'row' as const,
    gap: 6,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: t.fondoSuave,
  },
  chipActivo: { backgroundColor: t.acento },
  campo: {
    backgroundColor: t.fondoSuave,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: t.texto,
  },
  chipTexto: { fontWeight: '700' as const, color: t.texto },
  disenoCoche: {
    width: 84,
    alignItems: 'center' as const,
    gap: 2,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: t.fondoSuave,
  },
  disenoNombre: { fontSize: 12, fontWeight: '700' as const, color: t.textoSec },
  colores: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  colorAro: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  colorMuestra: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: 'rgba(0,0,0,0.25)' },
  segmentos: { flexDirection: 'row' as const, gap: 6 },
  segmento: {
    flex: 1,
    alignItems: 'center' as const,
    gap: 4,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: t.fondoSuave,
  },
  segmentoActivo: { backgroundColor: t.acento },
  segmentoTexto: { fontSize: 13, fontWeight: '700' as const, color: t.textoSec },
  leyenda: { gap: 8 },
  marca: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  punto: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: '#fff' },
});
