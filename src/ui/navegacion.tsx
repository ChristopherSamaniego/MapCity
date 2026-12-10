// Piezas visuales de la navegación: buscador, opciones de ruta, aviso de maniobra, tarjeta del
// semáforo, panel inferior con los semáforos que vienen y el coche en el mapa.
// Todas siguen el tema (claro de día, oscuro de noche).

import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Dimensions, Keyboard, type LayoutChangeEvent, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { agregarReciente, cargarRecientes, esFijo, type Fijo, type LugarGuardado, NOMBRE_FIJO } from '../datos/lugaresGuardados';
import type { TramoLento } from '../motor/flujo';
import { horaCorta } from '../motor/horarios';
import { Estado, Fase, Plan, Punto } from '../motor/tipos';
import { buscarDireccion, buscarEnTelefono } from '../nav/geocodificador';
import { formatoDistancia, formatoDuracion } from '../nav/geometria';
import { textoManiobra } from '../nav/instrucciones';
import { Progreso } from '../nav/navegador';
import { Lugar, Ruta, buscarLugares } from '../nav/servicios';
import { Sugerencia } from '../nav/salida';
import {
  Icono,
  NombreIcono,
  TextoIcono,
  avisoPrincipal,
  coloresNivel,
  iconoDeFlecha,
  iconoDeManiobra,
  nivelAviso,
} from './iconos';
import { elevacion, FASES, LETRA, ROSA, SIN_DATOS, Tema, useEstilos, useTema } from './tema';

const SEG_ATENTO = 3;

const horaLlegada = (s: number) =>
  new Date(Date.now() + s * 1000).toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
  });

// ---------------- Buscador ----------------

export function Buscador({
  cerca,
  lugares,
  modo = 'ir',
  onAbierto,
  onCerrar,
  onElegir,
  onAjustes,
  onAgregarLugar,
  onEditarLugar,
}: {
  cerca: Punto | null;
  lugares: LugarGuardado[];
  /** ir: elegir un destino; ubicar: acomodar un pin (solo mueve el mapa); parada: agregar una parada. */
  modo?: 'ir' | 'ubicar' | 'parada';
  onCerrar?: () => void;
  /** La lista está abierta (para quitar del mapa los botones que le quedarían encima). */
  onAbierto?: (abierto: boolean) => void;
  onElegir: (l: Lugar) => void;
  onAjustes: () => void;
  onAgregarLugar?: (id: Fijo | null) => void; // sin esto (manejando) no se agregan ni editan lugares
  onEditarLugar?: (l: LugarGuardado) => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  const ubicando = modo === 'ubicar';
  const [texto, setTexto] = useState('');
  const [resultados, setResultados] = useState<Lugar[]>([]);
  const [direccion, setDireccion] = useState<{ texto: string; lugar: Lugar } | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(false);
  const [enfocado, setEnfocado] = useState(false);
  const [recientes, setRecientes] = useState<Lugar[]>([]);
  const entrada = useRef<ComponentRef<typeof TextInput>>(null);
  // La ubicación cambia cada segundo; se lee de un ref para no repetir la búsqueda por eso.
  const cercaRef = useRef(cerca);
  useEffect(() => {
    cercaRef.current = cerca;
  }, [cerca]);
  const corto = texto.trim().length < 3;
  // La dirección con número (del teléfono) va primero: es más precisa que la del buscador
  const exacta = direccion && direccion.texto === texto ? direccion.lugar : null;
  const visibles = corto ? [] : exacta ? [exacta, ...resultados] : resultados;

  useEffect(() => {
    if (corto) return;
    let vigente = true;
    const id = setTimeout(() => {
      setCargando(true);
      buscarLugares(texto, cercaRef.current)
        .catch(() => (vigente ? buscarEnTelefono(texto) : []))
        .then((r) => vigente && (setResultados(r), setError(false)))
        .catch(() => vigente && setError(true))
        .finally(() => vigente && setCargando(false));
    }, 400);
    // Más espaciada: el teléfono limita cuántas direcciones se le piden
    const id2 = setTimeout(() => {
      buscarDireccion(texto)
        .then((lugar) => vigente && lugar && setDireccion({ texto, lugar }))
        .catch(() => undefined);
    }, 1000);
    return () => {
      vigente = false;
      clearTimeout(id);
      clearTimeout(id2);
    };
  }, [texto, corto]);

  const alEnfocar = () => {
    setEnfocado(true);
    if (!ubicando) cargarRecientes().then(setRecientes);
  };
  const cerrar = () => {
    setTexto('');
    setResultados([]);
    setDireccion(null);
    entrada.current?.blur();
    Keyboard.dismiss();
    onCerrar?.();
  };
  const elegir = (l: Lugar, reciente = true) => {
    cerrar();
    if (reciente && !ubicando) agregarReciente(l).catch(() => undefined);
    onElegir(l);
  };
  const irALugar = ({ latitude, longitude, nombre, detalle }: LugarGuardado) =>
    elegir({ latitude, longitude, nombre, detalle }, false);
  const agregar = (id: Fijo | null) => {
    cerrar();
    onAgregarLugar?.(id);
  };
  const editar = (l: LugarGuardado) => {
    cerrar();
    onEditarLugar?.(l);
  };
  const verAtajos = enfocado && !texto.trim() && !ubicando;
  const abierto = enfocado || !!texto;
  useEffect(() => {
    if (!abierto || !onAbierto) return;
    onAbierto(true);
    return () => onAbierto(false);
  }, [abierto, onAbierto]);
  // Casa y Trabajo siempre primero y en ese orden, aunque falten; luego los demás
  const filas: (LugarGuardado | Fijo)[] = [
    ...(['casa', 'trabajo'] as const).flatMap((id) => lugares.find((l) => l.id === id) ?? (onAgregarLugar ? id : [])),
    ...lugares.filter((l) => !esFijo(l.id)),
  ];

  return (
    <View style={e.buscador}>
      <View style={e.cajaBusqueda}>
        <Icono nombre={ubicando ? 'pin' : 'buscar'} tam={20} color={ubicando ? t.acento : t.textoTer} />
        <TextInput
          ref={entrada}
          style={e.entrada}
          placeholder={ubicando ? 'Busca la calle y el número' : modo === 'parada' ? '¿Dónde quieres parar?' : '¿A dónde vas?'}
          autoFocus={modo === 'parada'}
          placeholderTextColor={t.textoTer}
          value={texto}
          onChangeText={setTexto}
          onFocus={alEnfocar}
          onBlur={() => setEnfocado(false)}
          returnKeyType="search"
          autoCorrect={false}
          keyboardAppearance={t.oscuro ? 'dark' : 'light'}
        />
        {cargando && <ActivityIndicator size="small" color={t.acento} />}
        {(abierto || modo === 'parada') && !cargando && (
          <Pressable onPress={cerrar} hitSlop={10} accessibilityLabel="Cerrar la búsqueda">
            <Icono nombre="cerrar" tam={18} color={t.textoTer} style={{ marginHorizontal: 10 }} />
          </Pressable>
        )}
        {!abierto && modo === 'ir' && (
          <Pressable onPress={onAjustes} hitSlop={10} style={e.botonAjustes} accessibilityLabel="Ajustes">
            <Icono nombre="ajustes" tam={20} color={t.textoSec} />
          </Pressable>
        )}
      </View>
      {verAtajos && (
        <View style={e.resultados}>
          <ScrollView style={{ maxHeight: ALTO_LISTA }} keyboardShouldPersistTaps="handled">
            {filas.map((x) =>
              typeof x === 'string' ? (
                <FilaLugar
                  key={x}
                  icono={x}
                  nombre={NOMBRE_FIJO[x]}
                  detalle="Toca para ponerlo en el mapa"
                  onPress={() => agregar(x)}
                />
              ) : (
                <FilaLugar
                  key={x.id}
                  icono={x.icono}
                  color={x.color}
                  nombre={x.nombre}
                  detalle={x.detalle}
                  onPress={() => irALugar(x)}
                  onEditar={onEditarLugar && (() => editar(x))}
                />
              ),
            )}
            {onAgregarLugar && (
              <FilaLugar icono="mas" nombre="Agregar un lugar" detalle="" onPress={() => agregar(null)} />
            )}
            {recientes.map((l, i) => (
              <FilaLugar key={`r${i}`} icono="historial" nombre={l.nombre} detalle={l.detalle} onPress={() => elegir(l)} />
            ))}
          </ScrollView>
        </View>
      )}
      {(visibles.length > 0 || (error && !corto)) && (
        <View style={e.resultados}>
          <ScrollView style={{ maxHeight: ALTO_LISTA }} keyboardShouldPersistTaps="handled">
            {error && <Text style={[e.nota, { padding: 12 }]}>No se pudo buscar. Revisa tu conexión.</Text>}
            {visibles.map((l, i) => (
              <FilaLugar
                key={`${l.latitude},${l.longitude},${i}`}
                icono="pin"
                nombre={l.nombre}
                detalle={l.detalle}
                onPress={() => elegir(l)}
              />
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

/** La lista de resultados no pasa de aquí, para que el teclado no la tape. */
const ALTO_LISTA = Math.round(Dimensions.get('window').height * 0.4);

function FilaLugar({
  icono,
  color,
  nombre,
  detalle,
  onPress,
  onEditar,
}: {
  icono: NombreIcono;
  color?: string;
  nombre: string;
  detalle: string;
  onPress: () => void;
  onEditar?: () => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  return (
    <Pressable
      style={({ pressed }) => [e.resultado, pressed && e.presionado]}
      onPress={onPress}
      onLongPress={onEditar}
    >
      <Icono nombre={icono} tam={18} color={color ?? t.acento} />
      <View style={{ flex: 1 }}>
        <Text style={e.resultadoNombre} numberOfLines={1}>
          {nombre}
        </Text>
        {!!detalle && (
          <Text style={e.nota} numberOfLines={1}>
            {detalle}
          </Text>
        )}
      </View>
      {onEditar && (
        <Pressable onPress={onEditar} hitSlop={12} style={e.editar} accessibilityLabel={`Editar ${nombre}`}>
          <Icono nombre="lapiz" tam={16} color={t.textoSec} />
        </Pressable>
      )}
    </Pressable>
  );
}

// ---------------- Opciones de ruta ----------------

export interface InfoRuta {
  ruta: Ruta;
  semaforos: number;
  espera: number; // s estimados en semáforos
  total: number; // s de todo el viaje, con semáforos y el tráfico de siempre
  trafico: string; // de dónde sale ese total ("Estimado en hora pico")
  lentos: TramoLento[]; // donde se midió tráfico
  pronostico: { salida: number; total: number }[]; // cuánto tardarías saliendo a esa hora (ms); la primera es ahora
  peligrosos: number; // cruces con muchos accidentes sobre la ruta
  tianguis: number; // tianguis puestos hoy sobre la ruta
  encharcamientos: number | null; // sitios de encharcamiento sobre la ruta (si llueve o es probable que llueva)
  lluvia: 'lloviendo' | 'probable' | null;
  marchas: string[]; // marchas, rodadas o eventos que coinciden con el viaje (texto corto)
  robos: number | null; // zonas con robos a automovilistas sobre la ruta (null = aviso apagado)
  baches: number; // baches confirmados sobre la ruta
  costo: number | null; // $ estimados de gasolina
  hnc: string | null; // aviso de Hoy No Circula para la hora de salida o de llegada
  salida: Sugerencia | null;
}

/** Une frases en español: "a", "a y b", "a, b y c". */
const enLista = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);
const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Por qué elegir esta ruta en vez de la más rápida:
 * "+3 min, pero 5 semáforos menos y sin marcha".
 */
export function porQue(o: InfoRuta, rapida: InfoRuta): string | null {
  if (o === rapida) return null;
  const ventajas: string[] = [];
  const dSem = rapida.semaforos - o.semaforos;
  if (dSem >= 2) ventajas.push(cuantos(dSem, 'semáforo menos', 'semáforos menos'));
  if (rapida.marchas.length > 0 && o.marchas.length === 0)
    ventajas.push(rapida.marchas.length === 1 ? 'sin marcha' : 'sin marchas');
  if (rapida.tianguis > 0 && o.tianguis === 0) ventajas.push('sin tianguis');
  const dPel = rapida.peligrosos - o.peligrosos;
  if (dPel >= 1) ventajas.push(cuantos(dPel, 'cruce peligroso menos', 'cruces peligrosos menos'));
  if ((rapida.robos ?? 0) > (o.robos ?? 0)) ventajas.push('menos zonas de robo');
  if ((rapida.encharcamientos ?? 0) - (o.encharcamientos ?? 0) >= 1) ventajas.push('menos encharcamientos');
  const dBac = rapida.baches - o.baches;
  if (dBac >= 2) ventajas.push(cuantos(dBac, 'bache menos', 'baches menos'));
  if (rapida.ruta.cuota && !o.ruta.cuota) ventajas.push('sin casetas');
  else if (rapida.costo != null && o.costo != null && rapida.costo - o.costo >= 10)
    ventajas.push(`$${Math.round(rapida.costo - o.costo)} menos de gasolina`);

  const dt = o.total - rapida.total;
  const tiempo = dt < 60 ? 'Casi igual de rápida' : `+${Math.round(dt / 60)} min`;
  if (!ventajas.length) return dt < 60 ? tiempo : `${tiempo}, sin ventaja clara`;
  return `${tiempo}, pero ${enLista(ventajas.slice(0, 3))}`;
}

export function OpcionesRuta({
  destino,
  opciones,
  elegida,
  cargando,
  error,
  onElegir,
  onIniciar,
  onCancelar,
  llegada,
  paradas,
  eligiendoParada,
  onParada,
  onGasolina,
  onSubirParada,
  onQuitarParada,
  onGuardarLugar,
  onTrafico,
  viendoTrafico,
  onVerRutas,
  onQuitarTrafico,
  onAlto,
}: {
  onTrafico?: () => void; // ver el tráfico de este momento en el mapa
  viendoTrafico: boolean; // el panel se hace chico para dejar ver el mapa
  onVerRutas: () => void; // volver al panel completo, con el tráfico puesto
  onQuitarTrafico: () => void;
  onAlto: (px: number) => void; // cuánto tapa el panel desde abajo de la pantalla
  onGuardarLugar?: () => void; // guardar el destino en tus lugares (si no está ya)
  llegada?: string | null;
  paradas: Lugar[]; // en el orden en que se pasa por ellas
  eligiendoParada: boolean; // el buscador está abierto para elegir una
  onParada?: () => void; // abrir o cerrar ese buscador (sin esto, ya no caben más)
  onGasolina?: () => void;
  onSubirParada: (i: number) => void;
  onQuitarParada: (i: number) => void;
  destino: Lugar;
  opciones: InfoRuta[];
  elegida: number;
  cargando: boolean;
  error: boolean;
  onElegir: (i: number) => void;
  onIniciar: () => void;
  onCancelar: () => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  const masRapida = opciones.reduce(
    (m, o, i) => (o.total < opciones[m].total ? i : m),
    0,
  );
  // Solo se presume la diferencia si la hay: con empate no es "la de menos semáforos"
  const haySemaforos = opciones.some((o) => o.semaforos !== opciones[0].semaforos);
  const menosSemaforos = opciones.reduce((m, o, i) => (o.semaforos < opciones[m].semaforos ? i : m), 0);
  const masSegura = opciones.reduce((m, o, i) => (o.peligrosos < opciones[m].peligrosos ? i : m), 0);
  const hayDiferencia = opciones.some((o) => o.peligrosos !== opciones[masSegura].peligrosos);
  const varias = opciones.length > 1;
  const [verPronostico, setVerPronostico] = useState(false);
  const medir = (ev: LayoutChangeEvent) =>
    onAlto(Math.round(ev.nativeEvent.layout.height + estilosPanel(t).bottom));
  const una = opciones[elegida];
  if (viendoTrafico && una)
    return (
      <View style={e.panel} onLayout={medir}>
        <View style={e.agarradera} />
        <View style={e.filaOpcion}>
          <Text style={e.opcionTiempo}>{formatoDuracion(una.total)}</Text>
          <Text style={[e.detalle, { flexShrink: 1 }]} numberOfLines={1}>
            {formatoDistancia(una.ruta.distancia)} · {destino.nombre}
          </Text>
        </View>
        <View style={e.datosRuta}>
          <Leyenda color="#f2a33a" texto="Lento" />
          <Leyenda color="#e0483e" texto="Muy lento" />
          <Text style={[e.nota, { flexGrow: 1 }]}>Sin color: fluye</Text>
          <Pressable onPress={onQuitarTrafico} hitSlop={10}>
            <Text style={[e.nota, { color: t.textoAcento, fontWeight: '700' }]}>Quitar</Text>
          </Pressable>
        </View>
        <View style={[e.fila, { marginTop: 4 }]}>
          <Pressable style={[e.boton, e.botonSecundario, { flex: 1 }]} onPress={onVerRutas}>
            <Text style={e.botonTextoSec}>Ver rutas</Text>
          </Pressable>
          <Pressable style={[e.boton, { flex: 1 }]} onPress={onIniciar}>
            <Text style={e.botonTexto}>Iniciar</Text>
          </Pressable>
        </View>
      </View>
    );
  return (
    <View style={e.panel} onLayout={medir}>
      <View style={e.agarradera} />
      <Text style={e.titulo} numberOfLines={1}>
        {destino.nombre}
      </Text>
      {!!destino.detalle && (
        <Text style={e.nota} numberOfLines={1}>
          {destino.detalle}
        </Text>
      )}
      {!!llegada && (
        <View style={e.llegada}>
          <Text style={e.llegadaTexto} numberOfLines={1}>
            {llegada}
          </Text>
        </View>
      )}
      {cargando && <ActivityIndicator color={t.acento} style={{ marginVertical: 16 }} />}
      {error && <Text style={e.detalle}>No se encontró ruta. Revisa tu conexión o elige otro punto.</Text>}
      {opciones.map((o, i) => {
        const etiquetas = [
          varias && i === masRapida && 'Más rápida',
          haySemaforos && i === menosSemaforos && 'Menos semáforos',
          hayDiferencia && i === masSegura && 'Más segura',
        ].filter((x): x is string => !!x);
        return (
          <Pressable key={i} style={[e.opcion, i === elegida && e.opcionElegida]} onPress={() => onElegir(i)}>
            <View style={e.filaOpcion}>
              <Text style={e.opcionTiempo}>{formatoDuracion(o.total)}</Text>
              <Text style={e.detalle}>{formatoDistancia(o.ruta.distancia)}</Text>
              {etiquetas.map((x) => (
                <Text key={x} style={e.etiqueta}>
                  {x}
                </Text>
              ))}
            </View>
            {varias && i !== masRapida && (
              <Text style={e.porQue} numberOfLines={2}>
                {porQue(o, opciones[masRapida])}
              </Text>
            )}
            <View style={e.datosRuta}>
              <Dato icono="reloj" texto={o.trafico} />
              <Dato icono="semaforo" texto={`${o.semaforos} · ~${formatoDuracion(o.espera)} esperando`} />
              {o.peligrosos > 0 && <Dato icono="alerta" color={t.rojo} texto={`${o.peligrosos} cruces peligrosos`} />}
              {o.tianguis > 0 && <Dato icono="tianguis" texto={`${o.tianguis} tianguis hoy`} />}
              {!!o.encharcamientos && (
                <Dato
                  icono="lluvia"
                  texto={`${o.encharcamientos} zonas que se encharcan${o.lluvia === 'probable' ? ' (puede llover)' : ''}`}
                />
              )}
              {o.marchas.length > 0 && (
                <Dato
                  icono="marcha"
                  color={t.morado}
                  texto={o.marchas.length === 1 ? o.marchas[0] : `${o.marchas.length} marchas o eventos en el camino`}
                />
              )}
              {o.baches > 0 && <Dato icono="bache" color={t.ambar} texto={`${o.baches} baches confirmados`} />}
              {!!o.robos && <Dato icono="robo" color={t.rojo} texto={`${o.robos} zonas con robos a automovilistas`} />}
              {o.costo != null && (
                <Dato icono="gasolina" texto={`~$${Math.round(o.costo)}${o.ruta.cuota ? ' + casetas' : ''}`} />
              )}
              {o.costo == null && o.ruta.cuota && <Dato icono="tarjeta" texto="Con casetas" />}
            </View>
            {i === elegida && !!o.hnc && (
              <View style={e.hnc}>
                <Text style={e.hncTexto}>{o.hnc}</Text>
              </View>
            )}
            {i === elegida && o.salida && o.salida.minutos > 0 && (
              <TextoIcono
                icono="reloj"
                color={t.textoAcento}
                tam={14}
                style={e.salida}
                texto={`Si sales en ${o.salida.minutos} min esperarás ~${formatoDuracion(o.salida.ahorro)} menos en semáforos`}
              />
            )}
          </Pressable>
        );
      })}
      {verPronostico && !cargando && opciones[elegida] && <Pronostico horas={opciones[elegida].pronostico} />}
      {paradas.map((p, i) => (
        <View key={`${p.latitude},${p.longitude}`} style={e.fila}>
          <View style={e.numeroParada}>
            <Text style={e.numeroParadaTexto}>{i + 1}</Text>
          </View>
          <Text style={[e.detalle, { flex: 1, color: t.texto }]} numberOfLines={1}>
            {p.nombre}
          </Text>
          {i > 0 && (
            <Pressable onPress={() => onSubirParada(i)} disabled={cargando} hitSlop={10} accessibilityLabel={`Pasar antes por ${p.nombre}`}>
              <Icono nombre="recto" tam={16} color={t.textoSec} />
            </Pressable>
          )}
          <Pressable onPress={() => onQuitarParada(i)} disabled={cargando} hitSlop={10} accessibilityLabel={`Quitar ${p.nombre}`}>
            <Icono nombre="cerrar" tam={15} color={t.textoTer} style={{ marginLeft: 6 }} />
          </Pressable>
        </View>
      ))}
      {!cargando && opciones.length > 0 && (
        <View style={e.acciones}>
          <Accion icono="reloj" texto="¿Cuándo salir?" onPress={() => setVerPronostico((x) => !x)} />
          {onTrafico && <Accion icono="trafico" texto="Tráfico en vivo" onPress={onTrafico} />}
          {onParada && (
            <Accion icono={eligiendoParada ? 'cerrar' : 'mas'} texto={eligiendoParada ? 'Cancelar parada' : 'Parada'} onPress={onParada} />
          )}
          {onGasolina && <Accion icono="gasolina" texto="Gasolina" onPress={onGasolina} />}
          {onGuardarLugar && <Accion icono="estrella" texto="Guardar lugar" onPress={onGuardarLugar} />}
        </View>
      )}
      <View style={[e.fila, { marginTop: 4 }]}>
        <Pressable style={[e.boton, e.botonSecundario, { flex: 1 }]} onPress={onCancelar}>
          <Text style={e.botonTextoSec}>Cancelar</Text>
        </Pressable>
        <Pressable
          style={[e.boton, { flex: 2 }, !opciones.length && e.botonDeshabilitado]}
          disabled={!opciones.length}
          onPress={onIniciar}
        >
          <Text style={e.botonTexto}>Iniciar</Text>
        </Pressable>
      </View>
    </View>
  );
}

const ALTO_BARRA = 46;
/** Cuánto tardarías saliendo más tarde: una barra por hora de salida, con la mejor resaltada. */
function Pronostico({ horas }: { horas: InfoRuta['pronostico'] }) {
  const t = useTema();
  const e = useEstilos(estilos);
  if (!horas.length) return null;
  const hora = (ms: number) => horaCorta(new Date(ms));
  const menor = Math.min(...horas.map((h) => h.total));
  const mayor = Math.max(...horas.map((h) => h.total));
  const mejor = horas.find((h) => h.total === menor)!;
  const ahorro = horas[0].total - menor;
  const vale = ahorro >= 300 && ahorro >= horas[0].total * 0.1;
  return (
    <View style={e.pronostico}>
      <Text style={[e.detalle, { color: t.texto }]}>
        {vale
          ? `Si sales a las ${hora(mejor.salida)} tardas ${formatoDuracion(ahorro)} menos`
          : ahorro < 120 && mayor - horas[0].total >= 300
            ? 'Mejor sal ahora: al rato tardas más'
            : 'Esperar casi no cambia lo que tardas'}
      </Text>
      <View style={e.barras}>
        {horas.map((h, i) => {
          const veces = h.total / menor;
          const color = veces <= 1.1 ? t.verde : veces <= 1.35 ? t.ambar : t.rojo;
          // De la mitad a todo lo alto: si casi no cambia, las barras se ven casi iguales
          const alto = ALTO_BARRA * Math.max(0.2, 1 - ((mayor - h.total) / mayor) * 1.6);
          return (
            <View key={h.salida} style={e.barraCaja} accessible accessibilityLabel={`Saliendo a las ${hora(h.salida)}, ${formatoDuracion(h.total)}`}>
              <Text style={e.barraMin}>{Math.round(h.total / 60)}</Text>
              <View style={[e.barra, { height: alto, backgroundColor: color }]} />
              <Text style={e.barraHora}>{i ? hora(h.salida).replace(/ .*/, '') : 'Ahora'}</Text>
            </View>
          );
        })}
      </View>
      <Text style={e.nota}>Minutos de viaje según a qué hora salgas</Text>
    </View>
  );
}

function Accion({ icono, texto, onPress }: { icono: NombreIcono; texto: string; onPress: () => void }) {
  const t = useTema();
  const e = useEstilos(estilos);
  return (
    <Pressable style={({ pressed }) => [e.accion, pressed && { opacity: 0.6 }]} onPress={onPress}>
      <Icono nombre={icono} tam={15} color={t.acento} />
      <Text style={e.accionTexto}>{texto}</Text>
    </Pressable>
  );
}

function Leyenda({ color, texto }: { color: string; texto: string }) {
  const e = useEstilos(estilos);
  return (
    <View style={e.dato}>
      <View style={{ width: 16, height: 4, borderRadius: 2, backgroundColor: color }} />
      <Text style={e.nota}>{texto}</Text>
    </View>
  );
}

function Dato({ icono, texto, color }: { icono: NombreIcono; texto: string; color?: string }) {
  const t = useTema();
  const e = useEstilos(estilos);
  return (
    <View style={e.dato}>
      <Icono nombre={icono} tam={13} color={color ?? t.textoSec} />
      <Text style={e.nota}>{texto}</Text>
    </View>
  );
}

// ---------------- Aviso de la siguiente maniobra ----------------

export function BannerManiobra({ progreso }: { progreso: Progreso }) {
  const e = useEstilos(estilos);
  const { paso, distanciaPaso } = progreso;
  return (
    <View style={e.banner} pointerEvents="none">
      <View style={e.bannerIcono}>
        <Icono nombre={iconoDeManiobra(paso)} tam={44} color="#fff" grosor={2.6} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={e.bannerDistancia}>{formatoDistancia(distanciaPaso)}</Text>
        <Text style={e.bannerTexto} numberOfLines={2}>
          {textoManiobra(paso)}
        </Text>
        {!!paso.carriles && distanciaPaso < 600 && (
          <View style={e.carriles}>
            {paso.carriles.map((c, i) => (
              <View key={i} style={[e.carril, c.sirve && e.carrilSirve]}>
                {c.flechas.slice(0, 2).map((x, j) => (
                  <Icono
                    key={j}
                    nombre={iconoDeFlecha(x)}
                    tam={18}
                    color={c.sirve ? '#fff' : 'rgba(255,255,255,0.45)'}
                    grosor={2.4}
                  />
                ))}
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

// ---------------- Avisos ----------------

export interface Limite {
  vel: number; // km/h
  exceso: boolean;
  escolar?: boolean; // zona escolar
}

/** Señal circular de límite de velocidad (blanca como las reales); se pone roja si lo rebasas. */
export function SenalLimite({ limite }: { limite: Limite }) {
  const e = useEstilos(estilos);
  return (
    <View style={[e.senal, limite.exceso && e.senalExceso]}>
      <Text style={[e.senalTexto, limite.exceso && { color: '#fff' }]}>{limite.vel}</Text>
      {limite.escolar && <Text style={[e.senalEscolar, limite.exceso && { color: '#fff' }]}>ESCUELA</Text>}
    </View>
  );
}

/**
 * Aviso destacado, con color según su nivel: rojo (peligro), ámbar (precaución: baja la velocidad)
 * o neutro (información). `mas` = cuántos avisos más hay detrás de este.
 */
export function Alerta({ texto, mas = 0 }: { texto: string; mas?: number }) {
  const t = useTema();
  const e = useEstilos(estilos);
  const c = coloresNivel(t, nivelAviso(texto));
  return (
    <View style={[e.alerta, { backgroundColor: c.fondo, borderColor: c.borde }]}>
      <View style={{ flex: 1 }}>
        <TextoIcono texto={texto} color={c.icono} tam={18} lineas={2} style={[e.alertaTexto, { color: c.texto }]} />
      </View>
      {mas > 0 && <Text style={e.alertaMas}>+{mas}</Text>}
    </View>
  );
}

// ---------------- Tarjeta del semáforo que viene ----------------

export interface SemaforoProximo {
  id: string;
  distancia: number;
  plan?: Plan;
  estado: Estado | null;
}

/** Texto grande del estado: sin números en verde ni al final del rojo (seguridad). */
export function textoEstado(e: Estado): string {
  if (e.fase === 'verde') return 'VERDE';
  if (e.fase === 'amarillo') return 'AMARILLO';
  return e.restante <= SEG_ATENTO ? 'ATENTO' : `${e.restante}s`;
}

/** Semáforo vertical pequeño: se enciende la luz de la fase; sin datos, todas apagadas. */
export function Semaforito({ fase, chico = false }: { fase: Estado['fase'] | null; chico?: boolean }) {
  const e = useEstilos(estilos);
  const luces = ['rojo', 'amarillo', 'verde'] as const;
  return (
    <View style={[e.semaforito, chico && e.semaforitoChico]}>
      {luces.map((l) => (
        <View
          key={l}
          style={[
            e.foco,
            chico && e.focoChico,
            { backgroundColor: fase === l ? FASES[l] : '#3d393f' },
          ]}
        />
      ))}
    </View>
  );
}

/** Lo principal al manejar: el siguiente semáforo, su estado, el consejo y el límite. */
/** Velocidad actual en un círculo; el anillo se pone rojo si vas por encima del límite. */
export function Velocimetro({ kmh, exceso }: { kmh: number; exceso?: boolean }) {
  const t = useTema();
  const e = useEstilos(estilos);
  return (
    <View
      style={[e.velocimetro, { borderColor: exceso ? t.rojo : t.acento }, exceso && { backgroundColor: t.rojoSuave }]}
    >
      <Text style={[e.velocimetroNum, exceso && { color: t.rojo }]}>{Math.round(kmh)}</Text>
      <Text style={e.velocimetroUnidad}>km/h</Text>
    </View>
  );
}

interface Tramo {
  fase: Fase;
  seg: number;
}

const SIGUIENTE: Record<Fase, Fase> = { verde: 'amarillo', amarillo: 'rojo', rojo: 'verde' };

/** Fases del semáforo desde ahora hasta `ventana` segundos adelante, a partir del estado actual. */
function tramosFuturos(p: Plan, actual: Estado, ventana: number): Tramo[] {
  const tramos: Tramo[] = [];
  let fase = actual.fase;
  let seg = Math.max(actual.restante, 1);
  let t = 0;
  while (t < ventana && tramos.length < 12) {
    const s = Math.min(seg, ventana - t);
    tramos.push({ fase, seg: s });
    t += s;
    fase = SIGUIENTE[fase];
    seg = Math.max(p[fase], 1);
  }
  return tramos;
}

/** Fase en el segundo `t` de la línea de tiempo. */
function faseEn(tramos: Tramo[], t: number): Fase | null {
  let acum = 0;
  for (const x of tramos) {
    acum += x.seg;
    if (t < acum) return x.fase;
  }
  return null;
}

/**
 * Línea de tiempo del semáforo: lo que viene en los próximos segundos (verde, amarillo, rojo) y
 * una marca de cuándo llegas a tu velocidad actual. Se ve de un vistazo si alcanzas el verde.
 */
export function LineaTiempo({
  plan,
  estado,
  distancia,
  velocidad,
}: {
  plan: Plan;
  estado: Estado;
  distancia: number;
  velocidad?: number;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  const ventana = Math.min(Math.max(plan.ciclo * 1.25, 45), 150);
  const tramos = tramosFuturos(plan, estado, ventana);
  const eta = velocidad && velocidad > 1.5 ? distancia / velocidad : null;
  const enVentana = eta != null && eta < ventana;
  const faseLlegada = enVentana ? faseEn(tramos, eta) : null;
  return (
    <View style={{ gap: 3 }}>
      <View style={e.linea}>
        {tramos.map((x, i) => (
          <View
            key={i}
            style={{
              flex: x.seg,
              backgroundColor: FASES[x.fase],
              opacity: 0.85,
            }}
          />
        ))}
        {enVentana && <View style={[e.lineaMarca, { left: `${(eta / ventana) * 100}%`, borderColor: t.fondo }]} />}
      </View>
      <View style={e.fila}>
        <Text style={[e.nota, { flex: 1 }]}>ahora</Text>
        {faseLlegada ? (
          <Text style={[e.nota, { color: FASES[faseLlegada], fontWeight: '700' }]}>
            A tu velocidad llegas en {faseLlegada} ({Math.round(eta!)} s)
          </Text>
        ) : (
          <Text style={e.nota}>+{Math.round(ventana)} s</Text>
        )}
      </View>
    </View>
  );
}

export function TarjetaSemaforo({
  distancia,
  plan,
  estado,
  consejo,
  limite,
  velocidad,
}: {
  distancia: number | null;
  plan?: Plan;
  estado: Estado | null;
  consejo?: string | null;
  limite?: Limite | null;
  velocidad?: number; // m/s
}) {
  const e = useEstilos(estilos);
  return (
    <View style={{ gap: 8 }}>
      <View style={e.filaSemaforo}>
        <Semaforito fase={distancia != null ? (estado?.fase ?? null) : null} />
        <View style={{ flex: 1, gap: 2 }}>
          {distancia == null ? (
            <Text style={e.detalle}>Sin semáforo adelante</Text>
          ) : (
            <>
              <Text style={e.detalle}>Semáforo en {formatoDistancia(distancia)}</Text>
              {estado ? (
                <Text style={[e.estadoGrande, { color: FASES[estado.fase] }]}>{textoEstado(estado)}</Text>
              ) : (
                <Text style={e.sinDatos}>Sin datos todavía · se está midiendo</Text>
              )}
              {plan && estado && (
                <Text style={e.nota}>
                  Estimado · {Math.round(plan.confianza * 100)}% de confianza ·{' '}
                  {plan.fuente === 'en_vivo' ? 'en vivo' : 'histórico'}
                </Text>
              )}
            </>
          )}
          {!!consejo && <Text style={e.consejo}>{consejo}</Text>}
        </View>
        <View style={e.medidores}>
          {velocidad != null && <Velocimetro kmh={velocidad * 3.6} exceso={limite?.exceso} />}
          {limite && <SenalLimite limite={limite} />}
        </View>
      </View>
      {distancia != null && plan && estado && (
        <LineaTiempo plan={plan} estado={estado} distancia={distancia} velocidad={velocidad} />
      )}
    </View>
  );
}

// ---------------- Panel inferior durante la navegación ----------------

export function PanelNavegacion({
  progreso,
  semaforos,
  tiempo,
  esperaRestante,
  bloqueado,
  consejo,
  alertas = [],
  limite,
  velocidad,
  onTerminar,
  compartiendo,
  onCompartir,
}: {
  compartiendo?: boolean;
  onCompartir?: () => void;
  velocidad?: number;
  progreso: Progreso;
  semaforos: SemaforoProximo[];
  tiempo: number; // s que faltan (con semáforos y tráfico)
  esperaRestante: number;
  bloqueado: boolean;
  consejo?: string | null;
  alertas?: string[];
  limite?: Limite | null;
  onTerminar: () => void;
}) {
  const t = useTema();
  const e = useEstilos(estilos);
  const [primero, ...resto] = semaforos;
  // Un aviso a la vez (el más grave). Cerca de una vuelta (< 150 m) solo los de peligro, para no distraer.
  const vuelta = progreso.distanciaPaso < 150 && progreso.paso.tipo !== 'arrive';
  const visibles = vuelta ? alertas.filter((a) => nivelAviso(a) === 'peligro') : alertas;
  const principal = avisoPrincipal(visibles);
  return (
    <View style={e.panel} pointerEvents={bloqueado ? 'none' : 'auto'}>
      {principal && <Alerta texto={principal} mas={visibles.length - 1} />}
      <TarjetaSemaforo
        distancia={primero ? primero.distancia : null}
        plan={primero?.plan}
        estado={primero?.estado ?? null}
        consejo={consejo}
        limite={limite}
        velocidad={velocidad}
      />
      {resto.length > 0 && <FranjaSemaforos semaforos={semaforos} restante={progreso.restante} />}
      <View style={e.separador} />
      <View style={e.fila}>
        <View style={{ flex: 1 }}>
          <Text style={e.eta} numberOfLines={1} adjustsFontSizeToFit>
            {formatoDuracion(tiempo)}
          </Text>
          <Text style={e.etaHora} numberOfLines={1}>
            Llegas {horaLlegada(tiempo)}
          </Text>
          <Text style={e.nota} numberOfLines={2}>
            {formatoDistancia(progreso.restante)}
            {esperaRestante >= 60 ? ` · incluye ~${formatoDuracion(esperaRestante)} en semáforos` : ''}
          </Text>
        </View>
        {!bloqueado && onCompartir && (
          <Pressable style={[e.botonChico, e.botonCompartir]} onPress={onCompartir}>
            <TextoIcono
              icono="compartir"
              color={t.textoAcento}
              tam={16}
              style={e.botonTextoCompartir}
              texto={compartiendo ? 'Compartiendo' : 'Compartir'}
            />
          </Pressable>
        )}
        {!bloqueado && (
          <Pressable style={[e.botonChico, e.botonPeligro]} onPress={onTerminar}>
            <Text style={e.botonTextoChico}>Terminar</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/**
 * Los semáforos que vienen, en una franja: cada punto en su lugar sobre lo que falta del recorrido
 * (hasta 3 km), con el color de su fase. Se ve de un vistazo si viene una seguidilla.
 */
function FranjaSemaforos({ semaforos, restante }: { semaforos: SemaforoProximo[]; restante: number }) {
  const t = useTema();
  const e = useEstilos(estilos);
  const tramo = Math.max(300, Math.min(restante, 3000, semaforos[semaforos.length - 1].distancia * 1.08));
  const dentro = semaforos.filter((x) => x.distancia <= tramo);
  return (
    <View style={{ gap: 4 }}>
      <View style={e.franja}>
        <View style={[e.franjaRecorrido, { backgroundColor: t.acento }]} />
        {dentro.map((x, i) => (
          <View
            key={x.id}
            style={[
              e.franjaPunto,
              {
                left: `${(x.distancia / tramo) * 100}%`,
                backgroundColor: x.estado ? FASES[x.estado.fase] : SIN_DATOS,
                borderColor: t.fondo,
              },
              i === 0 && e.franjaPrimero,
            ]}
          />
        ))}
      </View>
      <View style={e.fila}>
        <Text style={[e.nota, { flex: 1 }]}>
          {semaforos.length} semáforos en {formatoDistancia(semaforos[semaforos.length - 1].distancia)}
        </Text>
        <Text style={e.nota}>{formatoDistancia(tramo)}</Text>
      </View>
    </View>
  );
}

// ---------------- El coche ----------------

export function Coche() {
  const e = useEstilos(estilos);
  return (
    <View style={e.coche}>
      <View style={e.flecha} />
    </View>
  );
}

// ---------------- Estilos ----------------

export const estilosPanel = (t: Tema) => ({
  position: 'absolute' as const,
  left: 10,
  right: 10,
  bottom: 24,
  backgroundColor: t.fondo,
  borderRadius: 22,
  paddingHorizontal: 16,
  paddingTop: 10,
  paddingBottom: 16,
  gap: 8,
  ...elevacion(t, 10),
});

const estilos = (t: Tema) => ({
  buscador: { position: 'absolute' as const, top: 52, left: 10, right: 10 },
  cajaBusqueda: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    backgroundColor: t.fondo,
    borderRadius: 16,
    paddingLeft: 14,
    paddingRight: 6,
    height: 52,
    gap: 8,
    ...elevacion(t, 6),
  },
  entrada: { flex: 1, fontSize: 17, color: t.texto },
  botonAjustes: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: t.fondoSuave,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  resultados: {
    marginTop: 8,
    backgroundColor: t.fondo,
    borderRadius: 16,
    overflow: 'hidden' as const,
    ...elevacion(t, 6),
  },
  resultado: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderColor: t.borde,
  },
  presionado: { backgroundColor: t.fondoSuave },
  pronostico: { backgroundColor: t.fondoSuave, borderRadius: 12, padding: 12, gap: 6 },
  barras: { flexDirection: 'row' as const, alignItems: 'flex-end' as const, gap: 6 },
  barraCaja: { flex: 1, alignItems: 'center' as const, gap: 2 },
  barra: { width: '70%' as const, borderRadius: 5 },
  barraMin: { fontFamily: LETRA.media, fontSize: 13, color: t.texto },
  barraHora: { fontSize: 11, color: t.textoSec },
  acciones: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6 },
  accion: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    backgroundColor: t.fondoSuave,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  accionTexto: { color: t.textoAcento, fontSize: 14, fontWeight: '600' as const },
  numeroParada: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: t.acento,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  numeroParadaTexto: { color: '#fff', fontSize: 12, fontFamily: LETRA.negra },
  editar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: t.fondoSuave,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  resultadoNombre: { fontSize: 15, fontWeight: '600' as const, color: t.texto },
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
  fila: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
  },
  // Si las etiquetas no caben junto al tiempo, pasan al renglón de abajo
  filaOpcion: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    alignItems: 'center' as const,
    columnGap: 8,
    rowGap: 4,
  },
  llegada: {
    backgroundColor: t.acentoSuave,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  hnc: { backgroundColor: t.rojoSuave, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  hncTexto: { color: t.rojo, fontSize: 13, fontWeight: '700' as const },
  llegadaTexto: {
    color: t.textoAcento,
    fontSize: 13,
    fontWeight: '600' as const,
  },
  opcion: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: t.borde,
    gap: 6,
  },
  opcionElegida: { borderColor: t.acento, backgroundColor: t.acentoSuave },
  opcionTiempo: { fontSize: 24, fontFamily: LETRA.negra, color: t.texto, letterSpacing: -0.3 },
  etiqueta: {
    backgroundColor: t.verdeSuave,
    color: t.verde,
    fontSize: 11,
    fontWeight: '700' as const,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden' as const,
  },
  porQue: { color: t.textoAcento, fontSize: 13, fontFamily: LETRA.media, marginTop: 2 },
  datosRuta: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    columnGap: 12,
    rowGap: 2,
  },
  dato: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
  },
  salida: { color: t.textoAcento, fontSize: 12, fontWeight: '600' as const },
  boton: {
    backgroundColor: t.acento,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 18,
    alignItems: 'center' as const,
  },
  botonSecundario: { backgroundColor: t.fondoSuave },
  botonPeligro: { backgroundColor: t.rojo },
  botonDeshabilitado: { opacity: 0.45 },
  botonTexto: { color: '#fff', fontWeight: '700' as const, fontSize: 16 },
  botonTextoSec: {
    color: t.oscuro ? t.texto : t.acento,
    fontWeight: '700' as const,
    fontSize: 16,
  },
  botonChico: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16 },
  botonTextoChico: { color: '#fff', fontWeight: '700' as const, fontSize: 15 },
  botonCompartir: { backgroundColor: t.acentoSuave, paddingHorizontal: 12 },
  botonTextoCompartir: { color: t.textoAcento, fontWeight: '700' as const, fontSize: 14 },
  banner: {
    position: 'absolute' as const,
    top: 52,
    left: 10,
    right: 10,
    backgroundColor: t.banner,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 14,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 14,
    ...elevacion(t, 8),
  },
  bannerIcono: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.18)',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  bannerDistancia: { color: '#fff', fontSize: 30, fontFamily: LETRA.negra, letterSpacing: -0.5, lineHeight: 34 },
  bannerTexto: { color: '#f6e6ed', fontSize: 16, fontWeight: '600' as const },
  carriles: { flexDirection: 'row' as const, gap: 4, marginTop: 6 },
  carril: {
    flexDirection: 'row' as const,
    minWidth: 30,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center' as const,
  },
  carrilSirve: { backgroundColor: 'rgba(255,255,255,0.22)', borderColor: '#fff' },
  filaSemaforo: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 14,
  },
  medidores: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
  },
  velocimetro: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 4,
    backgroundColor: t.fondo,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  velocimetroNum: {
    fontSize: 21,
    fontFamily: LETRA.negra,
    color: t.texto,
    lineHeight: 24,
  },
  velocimetroUnidad: {
    fontSize: 9,
    fontWeight: '700' as const,
    color: t.textoTer,
    marginTop: -1,
  },
  linea: {
    flexDirection: 'row' as const,
    height: 10,
    borderRadius: 5,
    overflow: 'visible' as const,
    backgroundColor: t.fondoSuave,
  },
  lineaMarca: {
    position: 'absolute' as const,
    top: -4,
    width: 6,
    height: 18,
    marginLeft: -3,
    borderRadius: 3,
    borderWidth: 1.5,
    backgroundColor: t.texto,
  },
  semaforito: {
    width: 30,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: '#1a181c',
    alignItems: 'center' as const,
    gap: 4,
  },
  semaforitoChico: { width: 14, paddingVertical: 2, borderRadius: 5, gap: 2 },
  foco: { width: 18, height: 18, borderRadius: 9 },
  focoChico: { width: 8, height: 8, borderRadius: 4 },
  estadoGrande: { fontSize: 40, fontFamily: LETRA.negra, lineHeight: 44, letterSpacing: -0.5 },
  sinDatos: { color: t.textoTer, fontSize: 15, fontWeight: '600' as const },
  franja: {
    height: 6,
    borderRadius: 3,
    marginVertical: 5,
    backgroundColor: t.fondoSuave,
  },
  franjaRecorrido: { position: 'absolute' as const, left: 0, top: 0, bottom: 0, width: 6, borderRadius: 3 },
  franjaPunto: {
    position: 'absolute' as const,
    top: -4,
    width: 14,
    height: 14,
    marginLeft: -7,
    borderRadius: 7,
    borderWidth: 2.5,
  },
  franjaPrimero: { top: -6, width: 18, height: 18, marginLeft: -9, borderRadius: 9 },
  separador: { height: 1, backgroundColor: t.borde },
  eta: { fontSize: 28, fontFamily: LETRA.negra, color: t.verde, letterSpacing: -0.5 },
  etaHora: { fontSize: 15, fontWeight: '600' as const, color: t.textoSec },
  coche: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fff',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderWidth: 3,
    borderColor: ROSA,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  flecha: {
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderBottomWidth: 16,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: ROSA,
    marginBottom: 3,
  },
  consejo: { color: t.verde, fontWeight: '700' as const, fontSize: 15 },
  alerta: {
    alignSelf: 'stretch' as const,
    backgroundColor: t.rojoSuave,
    borderColor: t.rojo,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
  },
  alertaTexto: { fontWeight: '700' as const, fontSize: 15 },
  alertaMas: { color: t.textoTer, fontSize: 12, fontFamily: LETRA.media },
  senal: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 5,
    borderColor: '#d6453c',
    backgroundColor: '#fff',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  senalExceso: { backgroundColor: '#d6453c' },
  senalTexto: { fontFamily: LETRA.negra, fontSize: 18, color: '#111' },
  senalEscolar: {
    fontSize: 6,
    fontWeight: '800' as const,
    color: '#111',
    marginTop: -2,
  },
});
