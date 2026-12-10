import { useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Alert, AppState, Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Accelerometer } from 'expo-sensors';
import { Objetivo, semaforoAdelante } from './src/motor/detector';
import { claveSentido, cruceDe, estadoActual, estimarTodos, medidoPorSentido } from './src/motor/estimador';
import {
  consejoOndaVerde,
  ondaCorredor,
  rondasDeEspera,
  textoConsejo,
  textoCorredor,
  textoRondas,
} from './src/motor/consejos';
import { detectarFallas, PosibleFalla } from './src/motor/fallas';
import { camaraAdelante } from './src/datos/camaras';
import { crucesEnRectangulo, peligroAdelante } from './src/datos/peligro';
import { limiteEn, MemoriaSenal } from './src/datos/velocidad';
import {
  encharcamientoAdelante,
  encharcamientosEnRuta,
  enZonaEscolar,
  TIANGUIS,
  tianguisActivo,
  tianguisEnRuta,
  TOPES,
} from './src/datos/camino';
import {
  costoGasolina,
  MEDIANA,
  Gasolinera,
  gasolinaBarata,
  gasolinerasSobreRuta,
  infoLlegada,
  NOMBRE_COMBUSTIBLE,
  textoLlegada,
} from './src/datos/servicios';
import { Clima, esDeNochePorHora } from './src/datos/clima';
import { useFonts } from 'expo-font';
import { Overpass_700Bold } from '@expo-google-fonts/overpass/700Bold';
import { Overpass_800ExtraBold } from '@expo-google-fonts/overpass/800ExtraBold';
import { Overpass_900Black } from '@expo-google-fonts/overpass/900Black';
import {
  HAY_TRAFICO,
  Mapa,
  type MapaRef,
  type Region,
} from './src/mapa';
import { Icono, TextoIcono, avisoPrincipal, sinIcono } from './src/ui/iconos';
import { elevacion, NOCHE, OSCURO, TemaContexto } from './src/ui/tema';
import { PantallaAjustes } from './src/ui/ajustes';
import {
  PanelAgregar,
  PanelGasolinera,
  PanelLlegada,
  PanelInicio,
  type Acceso,
  PanelManejo,
  PanelResumen,
  PanelSemaforo,
  Nota,
  Resumen,
  tituloGasolinera,
} from './src/ui/paneles';
import { estadoHoyNoCircula, hncEnViaje, tarjetaCircula, TARJETA_CARGANDO } from './src/motor/hoyNoCircula';
import { recordatorios } from './src/motor/tramites';
import { DetectorBaches } from './src/motor/baches';
import { DetectorChoque } from './src/motor/choque';
import { compararHoy, extraHoy, Rutina, rutinaAhora, textoHora, textoHoy, ViajeHecho } from './src/motor/rutinas';
import { borrarEstacionado, cargarEstacionado, Estacionado, guardarEstacionado, LOCATEL } from './src/datos/estacionado';
import { actualizarRutinas, borrarViajes, cargarViajes, completarViaje, registrarViaje } from './src/datos/frecuentes';
import {
  actualizarCompartido,
  Compartido,
  compartirDisponible,
  crearCompartido,
  mensajeCompartir,
  terminarCompartido,
} from './src/datos/compartir';
import { AvisoChoque } from './src/ui/choque';
import { HojaLugar, PanelLugar, PanelUbicar, PinCentral } from './src/ui/lugares';
import { AvisoPermiso, bienvenidaVista, marcarBienvenida, PantallaBienvenida } from './src/ui/bienvenida';
import { cancelarParquimetro, cargarParquimetro, programarAvisosAuto, programarParquimetro } from './src/datos/avisos';
import { cargarMedidos, detalleSemana, guardarMedido, resumenSemana, textoSemana, type ViajeMedido } from './src/datos/estadisticas';
import { borrarRecientes, COLORES_LUGAR, type Fijo, lugarEn, type LugarGuardado, NOMBRE_FIJO } from './src/datos/lugaresGuardados';
import type { Estacionamiento, Llegada } from './src/datos/servicios';
import { actualizarBaches, capaBaches, guardarGolpe, subirGolpes } from './src/datos/baches';
import { esDeNoche, ZONAS_ROBO, zonasRoboEnRuta } from './src/datos/robos';
import {
  activa,
  estorba,
  iconoMovilizacion,
  movilizacionesEnRuta,
  textoMovilizacion,
  ventana,
} from './src/datos/movilizaciones';
import { Contingencia } from './src/datos/contingencia';
import { VIGENCIA } from './src/datos/circula';
import { mejorSalida } from './src/nav/salida';
import { actualizarAuto, autoDisponible } from './modules/mapcity-auto';
import { Evento, ParadaLibre, Plan, Punto, Semaforo } from './src/motor/tipos';
import * as osm from './src/datos/osm';
import {
  AJUSTES_INICIALES,
  Ajustes,
  cargarAjustes,
  cargarEventos,
  cargarParadas,
  guardarAjustes,
} from './src/datos/almacen';
import {
  actualizarAgregados,
  actualizarParadas,
  actualizarRemotos,
  agregarSemaforo,
  cargarAgregadosLocales,
  combinar,
  descubrirSemaforos,
  servidorConfigurado,
  subirPendientes,
} from './src/datos/sincronizacion';
import {
  Modo,
  alDetectar,
  capturaActiva,
  detenerCaptura,
  iniciarCaptura,
  procesar,
  rumboDetector,
} from './src/captura';
import { desplazar, distancia } from './src/motor/geo';
import { cercaDeLinea, formatoDuracion } from './src/nav/geometria';
import { textoManiobra } from './src/nav/instrucciones';
import { Navegador, Progreso } from './src/nav/navegador';
import { esperaPromedio, SemaforoEnRuta, semaforosEnRuta } from './src/nav/semaforosEnRuta';
import { calcularRutaPor, calcularRutas, Lugar, Ruta } from './src/nav/servicios';
import {
  BannerManiobra,
  Buscador,
  InfoRuta,
  OpcionesRuta,
  Limite,
  PanelNavegacion,
  SemaforoProximo,
  textoEstado,
} from './src/ui/navegacion';
import { CDMX, enRegion, QUIETO_FIN, SEG_ATENTO, V_AUTO, V_BLOQUEO, V_RUMBO_GPS, VOLVER_A_SEGUIR, camaraManejo, camaraVista, margenesRuta, metrosRedondos, mitad, suavizarAngulo, type LimiteActual, type Viaje } from './src/principal/constantes';
import { useDatosCiudad } from './src/principal/useDatosCiudad';
import { useCapasVisibles } from './src/principal/capasVisibles';
import { useLugares } from './src/principal/useLugares';
import { AQUI, useViajesLugares } from './src/principal/useViajesLugares';
import { cambiarMantenimiento, cargarMantenimiento } from './src/datos/mantenimiento';
import { MANTENIMIENTO_INICIAL, pendientesAuto, type Mantenimiento } from './src/motor/mantenimiento';
import { horaCorta } from './src/motor/horarios';
import { actualizarFlujo, buscarFlujo, cargarFlujo, olvidarPendientes, subirFlujo } from './src/datos/flujo';
import { estimarRuta, type TramoLento } from './src/motor/flujo';
import { conTrafico, loQueFalta, paraLlegar, ritmoPropio, textoTrafico } from './src/motor/trafico';
import { SIN_VERIFICENTROS, type Verificentro, verificentrosPorCercania } from './src/datos/verificentros';
import { PanelVerificentros } from './src/ui/verificentros';
import { CapasMapa } from './src/principal/CapasMapa';
import { useTraficoCalles } from './src/principal/useTraficoCalles';
import { styles } from './src/principal/estilos';

export default function App() {
  // Overpass (la letra de los señalamientos de carretera) para números y títulos
  const [fuentes, errorFuentes] = useFonts({ Overpass_700Bold, Overpass_800ExtraBold, Overpass_900Black });
  const mapa = useRef<MapaRef>(null);
  const [region, setRegion] = useState<Region>(CDMX);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [paradas, setParadas] = useState<ParadaLibre[]>([]);
  const [versionRemota, setVersionRemota] = useState(0);
  const [ajustes, setAjustes] = useState<Ajustes>(AJUSTES_INICIALES);
  const [ahora, setAhora] = useState(Date.now());
  const [permiso, setPermiso] = useState(false);
  const [seleccionado, setSeleccionado] = useState<Semaforo | null>(null);
  const [gasElegida, setGasElegida] = useState<Gasolinera | null>(null);
  // Verificentros en el mapa: null = no se están viendo; si no, los cercanos y el que tocaste
  const [verificentros, setVerificentros] = useState<ReturnType<typeof verificentrosPorCercania> | null>(null);
  const [verificentroElegido, setVerificentroElegido] = useState<Verificentro | null>(null);
  const [manejando, setManejando] = useState(false);
  const [automatico, setAutomatico] = useState(false);
  const [modo, setModo] = useState<Modo | null>(null);
  const [velocidad, setVelocidad] = useState(0);
  const [posicion, setPosicion] = useState<Location.LocationObjectCoords | null>(null);
  const [proximo, setProximo] = useState<Objetivo | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [camara, setCamara] = useState<ReturnType<typeof camaraAdelante>>(null);
  const [peligro, setPeligro] = useState<ReturnType<typeof peligroAdelante>>(null);
  const [limite, setLimite] = useState<LimiteActual | null>(null);
  const [avisosCamino, setAvisosCamino] = useState<string[]>([]);
  const [buscando, setBuscando] = useState(false); // la lista del buscador está abierta
  const misLugares = useLugares(region, setAviso); // Casa, Trabajo y los que agregues
  const { clima, ubicacionAprox, contingencia: estadoConting, revisarCirculaYa, versionPrecios, agenda, capaMov } =
    useDatosCiudad(permiso);
  const contingencia = estadoConting.datos;
  const contingenciaRef = useRef<Contingencia | null>(null);
  contingenciaRef.current = contingencia;
  const climaRef = useRef<Clima | null>(null);
  climaRef.current = clima;
  const avisadosCamino = useRef(new Set<string>());
  const memoriaSenal = useRef(new MemoriaSenal());
  const brujula = useRef<number | null>(null); // rumbo de la brújula del teléfono
  const rumboSuave = useRef<number | null>(null);
  const fallaAvisada = useRef<string | null>(null);
  const [verAjustes, setVerAjustes] = useState(false);
  const [agregando, setAgregando] = useState(false); // modo "agregar semáforo que falta"
  const [guardandoSemaforo, setGuardandoSemaforo] = useState(false);
  const peligrosAvisados = useRef(new Set<string>());
  const excesoDesde = useRef<number | null>(null);
  const ultimoAvisoExceso = useRef(0);
  const hncAvisado = useRef('');
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const camarasAvisadas = useRef(new Set<string>());
  const consejoAvisado = useRef<string | null>(null);
  const viaje = useRef<Viaje | null>(null);
  const mediciones = useRef(0);
  const anunciado = useRef(false);
  const idsInteres = useRef<string[]>([]);
  const zonaInteres = useRef<readonly number[] | null>(null);
  const quietoDesde = useRef<number | null>(null);
  // Marchas y eventos del día (agenda SSC)
  const agendaRef = useRef({ agenda, capa: capaMov });
  agendaRef.current = { agenda, capa: capaMov };
  // Baches: última lectura del GPS (para ubicar el golpe) y último golpe guardado
  const ultimaPos = useRef<{ p: Location.LocationObjectCoords; v: number; t: number } | null>(null);
  const ultimoGolpe = useRef<{ latitude: number; longitude: number } | null>(null);
  // Dónde dejaste el auto, viajes de siempre, posible choque y viaje compartido
  const [estacionado, setEstacionado] = useState<Estacionado | null>(null);
  const [viajesHechos, setViajesHechos] = useState<ViajeHecho[]>([]);
  const [rutinasHechas, setRutinasHechas] = useState<Rutina[]>([]);
  const [ajustesListos, setAjustesListos] = useState(false);
  const [medidos, setMedidos] = useState<ViajeMedido[]>([]); // para el resumen semanal
  const [parquimetro, setParquimetro] = useState<number | null>(null); // cuándo vence (ms)
  const [verBienvenida, setVerBienvenida] = useState(false);
  const [permisoNegado, setPermisoNegado] = useState(false);
  const viajeConDestino = useRef(false);
  // Viaje navegando que se está midiendo: cuándo saliste y cuánto calculó la app (para "lo normal")
  const viajeMedido = useRef<{ t: number; est: number } | null>(null);
  // "¿Dónde dejo el auto?": se abre al llegar (o al ir despacio ya muy cerca), una vez por viaje
  const [hojaLlegada, setHojaLlegada] = useState<{ nombre: string; llegada: Llegada } | null>(null);
  const hojaMostrada = useRef<string | null>(null);
  const abrirHojaLlegada = (d: Lugar) => {
    const clave = `${d.latitude},${d.longitude}`;
    if (hojaMostrada.current === clave || d.detalle === 'Estacionamiento') return;
    hojaMostrada.current = clave;
    const l = infoLlegada(d);
    if (l.estacionamientos.length || l.parquimetros || l.parquimetroCerca) setHojaLlegada({ nombre: d.nombre, llegada: l });
  };
  const [choque, setChoque] = useState<number | null>(null); // cuándo se detectó
  const detectorChoque = useRef(new DetectorChoque());
  const [compartido, setCompartido] = useState<Compartido | null>(null);
  const compartidoRef = useRef<Compartido | null>(null);
  compartidoRef.current = compartido;
  const rojoVisto = useRef<string | null>(null); // semáforo donde te vimos esperar en rojo

  // Navegación
  const [destino, setDestino] = useState<Lugar | null>(null);
  const [opciones, setOpciones] = useState<InfoRuta[]>([]);
  const [verTrafico, setVerTrafico] = useState(false); // panel de rutas chico, para ver el tráfico
  const [altoPanel, setAltoPanel] = useState(0); // px que tapa el panel de rutas
  const [elegida, setElegida] = useState(0);
  const [cargandoRuta, setCargandoRuta] = useState(false);
  const [errorRuta, setErrorRuta] = useState(false);
  const [navegando, setNavegando] = useState(false);
  const [progreso, setProgreso] = useState<Progreso | null>(null);
  const [semRuta, setSemRuta] = useState<SemaforoEnRuta[]>([]);
  const semRutaRef = useRef<SemaforoEnRuta[]>([]);
  useEffect(() => {
    semRutaRef.current = semRuta;
  }, [semRuta]);
  const [rumboCoche, setRumboCoche] = useState(0);
  const navegador = useRef<Navegador | null>(null);
  const destinoRef = useRef<Lugar | null>(null);
  // Paradas en el camino que faltan (en orden): la ruta pasa por ellas; al recalcular se respetan
  const [escalas, setEscalas] = useState<Lugar[]>([]);
  const escalasRef = useRef<Lugar[]>([]);
  const ponerEscalas = (xs: Lugar[]) => {
    escalasRef.current = xs;
    setEscalas(xs);
  };
  const [eligiendoParada, setEligiendoParada] = useState(false);
  const [mantenimiento, setMantenimiento] = useState<Mantenimiento>(MANTENIMIENTO_INICIAL);
  const ajustesRef = useRef(ajustes);
  // La cámara sigue al coche hasta que mueves el mapa con el dedo; entonces te deja ver
  // y aparece "Recentrar". Vuelve sola tras un rato sin tocar el mapa, si vas en movimiento.
  const [siguiendo, setSiguiendo] = useState(true);
  const siguiendoRef = useRef(true);
  const ultimoGesto = useRef(0);
  const opcionesRef = useRef(false); // ¿estás viendo las opciones de ruta?
  useEffect(() => {
    opcionesRef.current = opciones.length > 0;
  }, [opciones]);
  const seguir = (si: boolean) => {
    siguiendoRef.current = si;
    setSiguiendo(si);
  };
  ajustesRef.current = ajustes;
  const ultimoRecalculo = useRef(0);
  const ultimaSincronia = useRef(0);
  const anunciosRuta = useRef(new Set<string>());

  mediciones.current = eventos.length + paradas.length;

  // ---------- Carga inicial ----------
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const recargar = () => {
    cargarEventos().then(setEventos);
    cargarParadas().then(setParadas);
  };

  const pedirUbicacion = () =>
    Location.requestForegroundPermissionsAsync()
      .then(({ status }) => {
        setPermiso(status === 'granted');
        setPermisoNegado(status === 'denied');
      })
      .catch(() => undefined);
  const terminarBienvenida = () => {
    setVerBienvenida(false);
    marcarBienvenida();
    pedirUbicacion();
  };
  // Si activaste la ubicación en Ajustes del teléfono y vuelves a la app
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      Location.getForegroundPermissionsAsync()
        .then(({ status }) => {
          setPermiso(status === 'granted');
          if (status === 'granted') setPermisoNegado(false);
        })
        .catch(() => undefined);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    recargar();
    cargarAgregadosLocales().then(() => setVersionRemota((v) => v + 1));
    cargarFlujo();
    cargarAjustes().then((a) => {
      setAjustes(a);
      setAjustesListos(true);
    });
    cargarEstacionado().then(setEstacionado);
    cargarViajes().then(setViajesHechos);
    cargarMedidos().then(setMedidos);
    cargarMantenimiento().then(setMantenimiento);
    cargarParquimetro().then((pq) => setParquimetro(pq?.vence ?? null));
    // La primera vez se explica qué hace la app y qué datos usa antes de pedir la ubicación
    bienvenidaVista().then((vista) => (vista ? pedirUbicacion() : setVerBienvenida(true)));
    // Si la medición en segundo plano siguió mientras la app estaba cerrada
    capturaActiva().then((activa) => {
      if (activa) {
        setModo('fondo');
        setManejando(true);
        setAutomatico(true); // no sabemos cómo empezó: que se apague sola al dejar de moverte
      }
    });
    const quitarOyente = alDetectar(recargar);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && recargar());
    return () => {
      quitarOyente();
      sub.remove();
    };
  }, []);

  // ---------- Viajes de siempre: rutinas y aviso semanal antes de la hora de salida ----------
  useEffect(() => {
    if (!ajustesListos) return;
    // Los lugares con horario ya tienen su propio aviso de "sal a tiempo"
    const conHorario = misLugares.lugares.filter((l) => l.horario?.dias.length);
    actualizarRutinas(viajesHechos, ajustes.frecuentes, conHorario).then((rs) =>
      setRutinasHechas(ajustes.frecuentes ? rs : []),
    );
  }, [viajesHechos, ajustes.frecuentes, ajustesListos, misLugares.lugares]);

  // Al tocar el aviso "¿Vas a ...?", se calcula la ruta a ese destino
  const respuestaAviso = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const r = respuestaAviso?.notification.request.content.data?.rutina as
      | { latitude: number; longitude: number; nombre: string }
      | undefined;
    if (!r || respuestaAviso?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
    if (!destinoRef.current && !navegador.current)
      elegirDestino({ latitude: r.latitude, longitude: r.longitude, nombre: r.nombre, detalle: 'Viaje de siempre' });
  }, [respuestaAviso]);

  // ---------- Avisos de Hoy No Circula, contingencia y verificación ----------
  const fechaHoy = new Date(ahora).toDateString(); // si la app sigue abierta al otro día, se programan los que siguen
  useEffect(() => {
    if (!ajustesListos || !estadoConting.lista) return;
    programarAvisosAuto({ digito: ajustes.placa, holograma: ajustes.holograma }, contingencia, ajustes.avisoNoche).catch(
      () => undefined,
    );
  }, [ajustesListos, estadoConting.lista, ajustes.placa, ajustes.holograma, ajustes.avisoNoche, contingencia, fechaHoy]);

  // ---------- Sincronización con el servidor (cada minuto) ----------
  const sincronizar = () => {
    subirPendientes();
    if (ajustesRef.current.baches) subirGolpes();
    if (ajustesRef.current.flujo) subirFlujo();
    const enCamino = navegador.current?.ruta;
    if (enCamino) actualizarFlujo(enCamino.linea).then(() => navegador.current?.ruta === enCamino && medirTrafico(enCamino));
    // Primero los de la ruta; de cada cruce se piden todos sus semáforos, porque se miden juntos
    const deRuta = semRutaRef.current.map((s) => s.semaforo.id);
    const tareas = [actualizarRemotos(osm.conSuCruce([...deRuta, ...idsInteres.current]))];
    if (zonaInteres.current) {
      const [s, w, n, e] = zonaInteres.current;
      tareas.push(actualizarParadas(s, w, n, e), actualizarAgregados(s, w, n, e));
      if (ajustesRef.current.baches) tareas.push(actualizarBaches(s, w, n, e));
    }
    Promise.all(tareas).then((r) => r.some(Boolean) && setVersionRemota((v) => v + 1));
  };
  useEffect(() => {
    const id = setInterval(sincronizar, 60000);
    return () => clearInterval(id);
  }, []);

  // ---------- Descubrimiento y estimaciones ----------
  const detectados = useMemo(() => descubrirSemaforos(paradas), [paradas, versionRemota]);
  const tick = Math.floor(ahora / 30000); // recalcular cada 30 s
  const todos = useMemo(() => combinar(eventos), [eventos, detectados, versionRemota]);
  const planes = useMemo(() => estimarTodos(todos, Date.now()), [todos, tick]);
  const planesRef = useRef(planes);
  planesRef.current = planes;
  // Lo medido en cada sentido, aunque aún no alcance para saber cuándo cambia
  const medicion = useMemo(() => medidoPorSentido(todos, Date.now()), [todos]);
  const medicionRef = useRef(medicion);
  medicionRef.current = medicion;
  const cruceDeClave = (k: string) => k.slice(0, k.lastIndexOf(':'));
  const aprendiendo = useMemo(() => new Set([...medicion.keys()].map(cruceDeClave)), [medicion]);
  /** Espera promedio en un semáforo de la ruta con lo que se sabe de él. Solo usa refs: también la llama el GPS. */
  const esperaEn = (s: SemaforoEnRuta) => {
    const k = claveSentido(s.semaforo.id, s.sector);
    return esperaPromedio(planesRef.current.get(k), medicionRef.current.get(k));
  };
  // Para el mapa: el sentido con mejor confianza de cada cruce
  const mejorPlan = useMemo(() => {
    const m = new Map<string, Plan>();
    for (const [k, p] of planes) {
      const id = cruceDeClave(k);
      if (!m.has(id) || m.get(id)!.confianza < p.confianza) m.set(id, p);
    }
    return m;
  }, [planes]);

  // Semáforos que, por cómo pasan los coches ahora, parecen apagados o en intermitente
  const fallas = useMemo(() => detectarFallas(todos, Date.now()), [todos, tick]);

  // ---------- Modo manejo ----------
  const empezarManejo = async (auto = false) => {
    setSeleccionado(null);
    if (!opcionesRef.current) seguir(true);
    setResumen(null);
    camarasAvisadas.current.clear();
    peligrosAvisados.current.clear();
    avisadosCamino.current.clear();
    memoriaSenal.current.reiniciar();
    detectorChoque.current.reiniciar();
    rojoVisto.current = null;
    // Ya vas manejando: el lugar donde estaba estacionado deja de servir
    borrarEstacionado();
    setEstacionado(null);
    // Sin preguntar por el estado: al activarse solo, esta función puede traer un valor viejo
    cancelarParquimetro().catch(() => undefined);
    setParquimetro(null);
    viaje.current = {
      inicio: Date.now(),
      metros: 0,
      ultimo: null,
      segSemaforo: 0,
      segDetenido: 0,
      ultimoT: Date.now(),
      semaforos: new Set(),
      medicionesInicio: mediciones.current,
    };
    setAutomatico(auto);
    setModo(await iniciarCaptura());
    setManejando(true);
    if (auto) setAviso('Detecté que vas manejando: modo manejo activado');
  };

  const terminarManejo = async () => {
    setManejando(false);
    setHojaLlegada(null);
    hojaMostrada.current = null;
    setAutomatico(false);
    setModo(null);
    quietoDesde.current = null;
    setCamara(null);
    setPeligro(null);
    setLimite(null);
    setAvisosCamino([]);
    const v = viaje.current;
    viaje.current = null;
    const fin = ultimaPos.current?.p;
    if (v && fin && v.metros > 300) guardarEstacionado(fin).then(setEstacionado);
    // Manejo sin destino: se guarda a dónde llegaste (solo en el teléfono) para aprender tus viajes de siempre
    if (v && fin && v.metros > 1500 && !viajeConDestino.current && ajustesRef.current.frecuentes)
      registrarViaje(fin, null, new Date(v.inicio)).then(setViajesHechos);
    viajeConDestino.current = false;
    if (v && v.metros > 300) {
      const r = {
        km: v.metros / 1000,
        minutos: (Date.now() - v.inicio) / 60000,
        semaforos: v.semaforos.size,
        minSemaforo: v.segSemaforo / 60,
        minDetenido: v.segDetenido / 60,
        mediciones: Math.max(0, mediciones.current - v.medicionesInicio),
      };
      setResumen(r);
      cambiarMantenimiento((m) => ({ ...m, km: m.km + r.km }))
        .then(setMantenimiento)
        .catch(() => undefined);
      guardarMedido({
        t: v.inicio,
        km: r.km,
        minutos: r.minutos,
        minSemaforo: r.minSemaforo,
        minDetenido: r.minDetenido,
        semaforos: r.semaforos,
      })
        .then(setMedidos)
        .catch(() => undefined);
    }
    await detenerCaptura();
  };

  // ---------- Navegación con ruta ----------
  /**
   * Voz según el modo elegido. ruta: indicaciones de vuelta; camino: topes, tianguis, marchas;
   * alerta: peligros, cámaras, velocidad; semaforo: la voz opcional de los semáforos (tiene su propio interruptor).
   */
  const hablar = (texto: string, tipo: 'ruta' | 'camino' | 'alerta' | 'semaforo' = 'alerta') => {
    const modo = ajustesRef.current.modoVoz;
    if (modo === 'silencio') return;
    if (modo === 'alertas' && (tipo === 'ruta' || tipo === 'camino')) return;
    Speech.speak(texto, { language: 'es-MX', useApplicationAudioSession: false });
  };

  const ubicacionActual = async () => {
    // `posicion` solo se actualiza al manejar: después se queda en el último punto del viaje
    if (manejando && posicion) return posicion;
    const reciente = await Location.getLastKnownPositionAsync({ maxAge: 60000, requiredAccuracy: 200 });
    if (reciente) return reciente.coords;
    const nueva = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null),
      new Promise<null>((listo) => setTimeout(() => listo(null), 8000)),
    ]);
    const p = nueva ?? (await Location.getLastKnownPositionAsync());
    if (!p) throw new Error('sin ubicación');
    return p.coords;
  };

  // ---------- Cuánto se tarda de verdad ----------
  const ritmo = useMemo(() => ritmoPropio(viajesHechos), [viajesHechos]);
  const ritmoRef = useRef(1);
  ritmoRef.current = ritmo;
  /** Lo medido en tus viajes a ese lugar ese día y a esa hora, si ya hay. */
  const factorMedido = (hasta: Punto, salida: Date) => {
    const min = salida.getHours() * 60 + salida.getMinutes();
    const r = rutinasHechas.find(
      (x) =>
        x.factor != null && x.dias.includes(salida.getDay()) && Math.abs(x.min - min) <= 90 && distancia(x, hasta) < 300,
    );
    return r?.factor ?? null;
  };
  /** `base`: s de ruta y semáforos, sin tráfico. */
  const tiempoParaLlegar = (base: number, hasta: Punto, llegada: Date) => {
    const seg = paraLlegar(base, llegada, ritmo);
    const f = factorMedido(hasta, new Date(llegada.getTime() - seg * 1000));
    return f ? base * f : seg;
  };
  /** En camino: s que faltan para llegar. Solo usa refs: también la llama el GPS. */
  const queFalta = (pr: Progreso) => {
    let falta = pr.tiempoRestante;
    let hecho = pr.hecho;
    for (const s of semRutaRef.current) {
      const w = esperaEn(s);
      if (s.a > pr.a) falta += w;
      else hecho += w;
    }
    return loQueFalta(falta, hecho, pr.desde, Date.now(), ritmoRef.current * razonRuta.current);
  };
  /** Cuánto tarda una ruta con lo que se ha medido; lo demás, con el tráfico de siempre. */
  const evaluar = (ruta: Ruta, espera: number, salida: Date) => estimarRuta(ruta, espera, salida, ritmoRef.current, buscarFlujo);
  // En camino: el tráfico medido en la ruta, para pintarlo y para la hora de llegada. Solo usa refs.
  const [lentosNav, setLentosNav] = useState<TramoLento[]>([]);
  const razonRuta = useRef(1);
  const medirTrafico = (ruta: Ruta, sems = semRutaRef.current) => {
    const espera = sems.reduce((t, s) => t + esperaEn(s), 0);
    const ahoraMismo = new Date();
    const est = evaluar(ruta, espera, ahoraMismo);
    const razon = est.total / Math.max(1, conTrafico(ruta.duracion + espera, ahoraMismo, ritmoRef.current));
    razonRuta.current = Math.min(2.5, Math.max(0.5, razon));
    setLentosNav(est.lentos);
  };
  /** Espera a que bajen las velocidades de la ruta, pero no más de 2.5 s: sin ellas también se puede. */
  const bajarTrafico = (lineas: Ruta['linea'][]) =>
    Promise.race([Promise.all(lineas.map(actualizarFlujo)), new Promise((listo) => setTimeout(listo, 2500))]);

  const infoDe = (ruta: Ruta): InfoRuta => {
    const sems = semaforosEnRuta(ruta.linea, osm.enRectangulo);
    const espera = sems.reduce((t, s) => t + esperaEn(s), 0);
    // Cruces peligrosos a menos de 25 m de la ruta
    const lats = ruta.linea.puntos.map((p) => p.latitude);
    const lons = ruta.linea.puntos.map((p) => p.longitude);
    const peligrosos = crucesEnRectangulo(
      Math.min(...lats) - 0.0003,
      Math.min(...lons) - 0.0003,
      Math.max(...lats) + 0.0003,
      Math.max(...lons) + 0.0003,
    ).filter((c) => cercaDeLinea(ruta.linea, c, 25) != null).length;
    const a = ajustesRef.current;
    const salida = Date.now();
    const fin = ruta.linea.puntos[ruta.linea.puntos.length - 1];
    // Manda lo de este momento; si no hay, lo que sueles tardar a ese lugar; si no, la estimación
    const duraSaliendo = (cuando: Date) => {
      const est = evaluar(ruta, espera, cuando);
      const f = est.vivo >= 0.3 ? null : factorMedido(fin, cuando);
      return { est, medido: f != null, total: f != null ? (ruta.duracion + espera) * f : est.total };
    };
    const { est, medido, total } = duraSaliendo(new Date(salida));
    const llegadaT = salida + total * 1000;
    // Lluvia: si ya llueve o es probable en la próxima hora, se cuentan los sitios que se encharcan
    const cl = climaRef.current;
    const lluvia = cl?.lloviendo ? 'lloviendo' : cl && cl.probabilidadProxima >= 50 ? 'probable' : null;
    const { agenda: ag, capa } = agendaRef.current;
    const marchas = ag
      ? movilizacionesEnRuta(capa, ag.fecha, ruta.linea, salida, llegadaT).map(
          (m) => `${textoMovilizacion(m)} · ${m.lugar.length > 45 ? `${m.lugar.slice(0, 44)}…` : m.lugar}`,
        )
      : [];
    const precio = MEDIANA[a.combustible];
    return {
      ruta,
      semaforos: sems.length,
      espera,
      total,
      trafico: medido
        ? 'Lo que sueles tardar'
        : est.vivo >= 0.3
          ? 'Con el tráfico de este momento'
          : est.medido >= 0.3
            ? 'Con velocidades medidas a esta hora'
            : textoTrafico(new Date(salida)),
      lentos: est.lentos,
      pronostico: [0, 30, 60, 90, 120, 180].map((min) => {
        const cuando = salida + min * 60000;
        return { salida: cuando, total: min ? duraSaliendo(new Date(cuando)).total : total };
      }),
      peligrosos,
      tianguis: tianguisEnRuta(ruta.linea).length,
      encharcamientos: lluvia ? encharcamientosEnRuta(ruta.linea).length : null,
      lluvia,
      marchas,
      robos: a.robos ? zonasRoboEnRuta(ruta.linea).length : null,
      baches: a.baches ? capaBaches().sobreLinea(ruta.linea, 12).length : 0,
      costo: precio > 0 ? costoGasolina(ruta.distancia, a.rendimiento, precio).pesos : null,
      hnc: hncEnViaje(
        { digito: a.placa, holograma: a.holograma },
        new Date(salida),
        new Date(llegadaT),
        contingenciaRef.current,
      ),
      salida: mejorSalida(ruta, sems, todos),
    };
  };

  const elegirDestino = async (lugar: Lugar) => {
    ponerEscalas([]);
    setEligiendoParada(false);
    misLugares.elegir(null);
    setSeleccionado(null);
    setGasElegida(null);
    setVerificentros(null);
    setDestino(lugar);
    destinoRef.current = lugar;
    setOpciones([]);
    setErrorRuta(false);
    setCargandoRuta(true);
    try {
      const origen = await ubicacionActual();
      const rutas = await calcularRutas(origen, lugar);
      await bajarTrafico(rutas.map((r) => r.linea));
      const info = rutas.map(infoDe);
      setOpciones(info);
      // OSRM no deja excluir calles: si la más rápida pasa por un tianguis puesto o una marcha y otra
      // alternativa no, se propone esa cuando cuesta poco (hasta 15% o 5 min más). Se puede cambiar tocando la otra.
      const estorbos = (o: InfoRuta) => o.tianguis + o.marchas.length;
      const libre = info.findIndex((o) => estorbos(o) === 0);
      const extra = libre > 0 ? info[libre].ruta.duracion - info[0].ruta.duracion : Infinity;
      if (info[0] && estorbos(info[0]) > 0 && libre > 0 && extra <= Math.max(300, info[0].ruta.duracion * 0.15)) {
        setElegida(libre);
        const que = info[0].marchas.length
          ? '📢 Elegí una ruta que evita una marcha o evento'
          : '🛒 Elegí una ruta que no pasa por tianguis';
        setAviso(`${que} (${extra < 60 ? 'casi igual de rápida' : `+${Math.round(extra / 60)} min`})`);
      } else {
        // Menos baches (como "evitar caminos en mal estado"): solo si la diferencia es clara y cuesta poco
        const moto = ajustesRef.current.vehiculo === 'moto';
        const lisa = info.reduce((m, o, i) => (o.baches < info[m].baches ? i : m), 0);
        const extraB = lisa > 0 ? info[lisa].ruta.duracion - info[0].ruta.duracion : Infinity;
        if (
          lisa > 0 &&
          estorbos(info[lisa]) === 0 &&
          info[0].baches - info[lisa].baches >= (moto ? 2 : 4) &&
          extraB <= Math.max(moto ? 240 : 120, info[0].ruta.duracion * (moto ? 0.12 : 0.08))
        ) {
          setElegida(lisa);
          setAviso(
            `🕳️ Elegí una ruta con ${info[0].baches - info[lisa].baches} baches menos (${extraB < 60 ? 'casi igual de rápida' : `+${Math.round(extraB / 60)} min`})`,
          );
        } else setElegida(0);
      }
      seguir(false);
    } catch {
      setErrorRuta(true);
    } finally {
      setCargandoRuta(false);
    }
  };

  const activarRuta = (ruta: Ruta) => {
    navegador.current = new Navegador(ruta);
    const sems = semaforosEnRuta(ruta.linea, osm.enRectangulo);
    setSemRuta(sems);
    medirTrafico(ruta, sems);
    anunciosRuta.current.clear();
  };

  // Al ver rutas, se encuadran completas en lo que deja libre el panel (que cambia de alto). Si ya moviste
  // el mapa con el dedo, se respeta.
  const traficoPuesto = HAY_TRAFICO && ajustes.trafico;
  const traficoCalles = useTraficoCalles(region, ajustes.calles && !traficoPuesto); // el de Apple ya trae el suyo
  const cambioMapa = useRef({ trafico: traficoPuesto, t: 0 });
  const encuadre = useRef<{ opciones: InfoRuta[]; t: number } | null>(null);
  useEffect(() => {
    if (cambioMapa.current.trafico !== traficoPuesto) cambioMapa.current = { trafico: traficoPuesto, t: Date.now() };
    if (!destino || navegando || !opciones.length || !altoPanel) return;
    if (encuadre.current?.opciones !== opciones) encuadre.current = { opciones, t: Date.now() };
    if (ultimoGesto.current > encuadre.current.t) return;
    // Al encender o apagar el tráfico el mapa se vuelve a montar: se le da un momento
    const id = setTimeout(
      () =>
        mapa.current?.fitToCoordinates(
          [...opciones.flatMap((o) => o.ruta.linea.puntos.filter((_, i) => i % 10 === 0)), ...escalas, destino],
          { edgePadding: margenesRuta(altoPanel), animated: true },
        ),
      Math.max(0, cambioMapa.current.t + 500 - Date.now()),
    );
    return () => clearTimeout(id);
  }, [opciones, altoPanel, destino, navegando, traficoPuesto]);

  const iniciarNavegacion = async () => {
    const info = opciones[elegida];
    if (!info) return;
    activarRuta(info.ruta);
    setVerTrafico(false);
    setEligiendoParada(false);
    setOpciones([]);
    setNavegando(true);
    seguir(true);
    // La cámara va de inmediato a ti, sin esperar la primera lectura del GPS
    ubicacionActual()
      .then((p) =>
        mapa.current?.animateCamera(camaraManejo(p, rumboCoche, 0, ajustesRef.current.vista3d), { duration: 800 }),
      )
      .catch(() => undefined);
    hablar('Iniciando ruta', 'ruta');
    viajeConDestino.current = true;
    if (destino && ajustesRef.current.frecuentes) {
      const salida = new Date();
      // Con paradas no se mide cuánto tardas: contaría el tiempo que estuviste en ellas
      viajeMedido.current = escalas.length ? null : { t: salida.getTime(), est: info.ruta.duracion + info.espera };
      registrarViaje(destino, destino.nombre, salida).then(setViajesHechos);
    }
    if (!manejando) await empezarManejo(false);
  };

  /** Crea (una vez) el enlace de "compartir mi llegada" y abre el menú de compartir del teléfono. */
  const compartirLlegada = async () => {
    try {
      let c = compartidoRef.current;
      if (!c) {
        c = await crearCompartido(destinoRef.current?.nombre ?? 'mi destino');
        compartidoRef.current = c;
        setCompartido(c);
        const u = ultimaPos.current;
        if (u && progreso)
          actualizarCompartido(
            c,
            u.p,
            Date.now() + queFalta(progreso) * 1000,
            progreso.restante,
            true,
          );
      }
      await Share.share({ message: mensajeCompartir(c) });
    } catch {
      setAviso('No se pudo crear el enlace para compartir. Revisa tu conexión.');
    }
  };

  /** "Cargar gasolina en el camino": las más baratas sobre la ruta, con el tiempo extra del desvío. */
  const buscarGasolina = async () => {
    const base = opciones[elegida];
    const dest = destinoRef.current;
    if (!base || !dest) return;
    const c = ajustesRef.current.combustible;
    const candidatas = gasolinerasSobreRuta(base.ruta.linea, c);
    if (!candidatas.length) {
      setAviso('No hay gasolineras con precio sobre esta ruta');
      return;
    }
    setCargandoRuta(true);
    try {
      const origen = await ubicacionActual();
      // La gasolinera va entre las paradas que ya hay, según por dónde pasa la ruta
      const con = (g: (typeof candidatas)[number]): Lugar[] => {
        const antes = base.ruta.pasos.filter((s) => s.tipo === 'parada' && s.a < g.a).length;
        const { latitude, longitude } = g;
        const xs = [...escalas];
        xs.splice(antes, 0, { latitude, longitude, nombre: `${tituloGasolinera(g)} · $${g[c].toFixed(2)}`, detalle: 'Gasolinera' });
        return xs;
      };
      const rutas = await Promise.all(candidatas.map((g) => calcularRutaPor(origen, con(g), dest).catch(() => null)));
      const botones = candidatas.flatMap((g, i) => {
        const r = rutas[i];
        if (!r) return [];
        const info = infoDe(r);
        const extra = Math.max(0, Math.round((info.total - base.total) / 60));
        const texto = `${tituloGasolinera(g)} · $${g[c].toFixed(2)} · +${extra} min`;
        return [
          {
            text: texto,
            onPress: () => {
              ponerEscalas(con(g));
              setOpciones([info]);
              setElegida(0);
            },
          },
        ];
      });
      if (!botones.length) setAviso('No se pudo calcular el desvío. Revisa tu conexión.');
      else
        Alert.alert(
          'Cargar gasolina en el camino',
          `Las más baratas sobre tu ruta (${NOMBRE_COMBUSTIBLE[c].toLowerCase()}). Los minutos son lo que agrega el desvío.`,
          [...botones, { text: 'Cancelar', style: 'cancel' }],
        );
    } catch {
      setAviso('No se pudo calcular el desvío. Revisa tu conexión.');
    } finally {
      setCargandoRuta(false);
    }
  };
  /** Cambia las paradas y vuelve a calcular la ruta. */
  const cambiarEscalas = async (xs: Lugar[]) => {
    const dest = destinoRef.current;
    if (!dest || cargandoRuta) return;
    if (!xs.length) return elegirDestino(dest);
    setCargandoRuta(true);
    try {
      const origen = await ubicacionActual();
      const ruta = await calcularRutaPor(origen, xs, dest);
      if (!ruta) throw new Error('sin ruta');
      await bajarTrafico([ruta.linea]);
      if (destinoRef.current !== dest || navegador.current) return; // cambiaste de destino o ya saliste
      ponerEscalas(xs);
      setErrorRuta(false);
      setOpciones([infoDe(ruta)]);
      setElegida(0);
    } catch {
      setAviso('No se pudo calcular la ruta con esa parada. Revisa tu conexión.');
    } finally {
      setCargandoRuta(false);
    }
  };
  const agregarEscala = ({ latitude, longitude, nombre, detalle }: Lugar) => {
    setEligiendoParada(false);
    const dest = destinoRef.current;
    if (!dest) return;
    if ([...escalas, dest].some((x) => distancia(x, { latitude, longitude }) < 25)) return setAviso('Ese lugar ya está en tu ruta');
    cambiarEscalas([...escalas, { latitude, longitude, nombre, detalle }]);
  };

  const cancelarDestino = () => {
    ponerEscalas([]);
    setEligiendoParada(false);
    setDestino(null);
    destinoRef.current = null;
    setOpciones([]);
    setVerTrafico(false);
    setErrorRuta(false);
  };

  const terminarNavegacion = async () => {
    navegador.current = null;
    viajeMedido.current = null;
    if (compartidoRef.current) terminarCompartido(compartidoRef.current);
    setCompartido(null);
    setNavegando(false);
    setProgreso(null);
    setSemRuta([]);
    cancelarDestino();
    await terminarManejo();
  };

  /** Desde "¿Dónde dejo el auto?": te lleva al estacionamiento elegido sin pasar por las opciones de ruta. */
  const irAEstacionamiento = async (e: Estacionamiento) => {
    setHojaLlegada(null);
    const lugar: Lugar = { latitude: e.latitude, longitude: e.longitude, nombre: e.nombre, detalle: 'Estacionamiento' };
    try {
      const p = await ubicacionActual();
      const [ruta] = await calcularRutas(p, lugar, rumboCoche);
      if (!ruta) return;
      ponerEscalas([]);
      setDestino(lugar);
      destinoRef.current = lugar;
      setOpciones([]);
      activarRuta(ruta);
      setNavegando(true);
      seguir(true);
      hablar(`Vamos a ${e.nombre}`, 'ruta');
      if (!manejando) await empezarManejo(false);
    } catch {
      setAviso('No se pudo calcular la ruta al estacionamiento');
    }
  };

  const recalcular = async (p: { latitude: number; longitude: number }, rumbo: number | null) => {
    const dest = destinoRef.current;
    if (!dest || Date.now() - ultimoRecalculo.current < 15000) return;
    ultimoRecalculo.current = Date.now();
    hablar('Recalculando ruta', 'ruta');
    try {
      const faltan = escalasRef.current;
      const ruta = faltan.length ? await calcularRutaPor(p, faltan, dest, rumbo) : (await calcularRutas(p, dest, rumbo))[0];
      if (ruta && navegador.current) activarRuta(ruta);
    } catch {
      // sin conexión: se reintenta en 15 s
    }
  };

  /** Avisos de vuelta por voz: uno con anticipación y otro justo antes. */
  const anunciarManiobra = (pr: Progreso, v: number) => {
    if (pr.paso.tipo === 'arrive') return;
    const lejos = Math.max(250, v * 20); // ~20 s antes
    const clave = (n: string) => `${pr.indicePaso}:${n}`;
    if (pr.distanciaPaso < 60 && !anunciosRuta.current.has(clave('cerca'))) {
      anunciosRuta.current.add(clave('cerca'));
      anunciosRuta.current.add(clave('lejos'));
      hablar(textoManiobra(pr.paso), 'ruta');
    } else if (
      pr.distanciaPaso < lejos &&
      pr.distanciaPaso > 150 &&
      !anunciosRuta.current.has(clave('lejos'))
    ) {
      anunciosRuta.current.add(clave('lejos'));
      hablar(`En ${Math.round(pr.distanciaPaso / 50) * 50} metros, ${textoManiobra(pr.paso).toLowerCase()}`, 'ruta');
    }
  };

  // Pantalla siempre encendida mientras manejas
  useEffect(() => {
    if (!manejando) return;
    activateKeepAwakeAsync('manejo');
    return () => {
      deactivateKeepAwake('manejo');
    };
  }, [manejando]);

  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => setAviso(null), 6000);
    return () => clearTimeout(id);
  }, [aviso]);

  // Arranque automático: con la app abierta, si detecta velocidad de coche, entra a modo manejo solo
  useEffect(() => {
    if (manejando || !permiso || !ajustes.autoManejo) return;
    let rapidas = 0;
    let sub: Location.LocationSubscription | null = null;
    let activo = true;
    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Balanced, timeInterval: 3000, distanceInterval: 10 },
      (loc) => {
        rapidas = (loc.coords.speed ?? 0) > V_AUTO ? rapidas + 1 : 0;
        if (rapidas >= 2 && activo) {
          activo = false;
          empezarManejo(true);
        }
      },
    ).then((s) => {
      if (activo) sub = s;
      else s.remove();
    });
    return () => {
      activo = false;
      sub?.remove();
    };
  }, [manejando, permiso, ajustes.autoManejo]);

  // Brújula del teléfono: da el rumbo cuando vas despacio o caminando (el GPS ahí no sirve)
  useEffect(() => {
    if (!manejando) return;
    let sub: Location.LocationSubscription | null = null;
    let activo = true;
    Location.watchHeadingAsync((h) => {
      const r = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
      if (r >= 0 && h.accuracy !== 0) brujula.current = r;
    })
      .then((s) => {
        if (activo) sub = s;
        else s.remove();
      })
      .catch(() => undefined);
    return () => {
      activo = false;
      sub?.remove();
      brujula.current = null;
      rumboSuave.current = null;
    };
  }, [manejando]);

  // La pantalla sigue al coche. En modo "primer_plano" además alimenta al detector;
  // en modo "fondo" de eso se encarga la tarea en segundo plano.
  useEffect(() => {
    if (!manejando || !modo) return;
    let sub: Location.LocationSubscription | null = null;
    let activo = true;
    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
      (loc) => {
        if (modo === 'primer_plano') procesar([loc]);
        const p = loc.coords;
        const v = Math.max(0, p.speed ?? 0);
        const gps = rumboDetector() ?? (p.heading != null && p.heading >= 0 ? p.heading : null);
        const crudo = v >= V_RUMBO_GPS && gps != null ? gps : (brujula.current ?? (v > 1 ? gps : null));
        if (crudo != null)
          rumboSuave.current = suavizarAngulo(rumboSuave.current, crudo, v >= V_RUMBO_GPS ? 0.6 : 0.35);
        const rumbo = rumboSuave.current;
        setVelocidad(v);
        setPosicion(p);
        ultimaPos.current = { p, v, t: Date.now() };
        // Posible choque: golpe muy fuerte (acelerómetro) y el auto quedó detenido
        if (ajustesRef.current.choque && detectorChoque.current.revisar(Date.now(), v))
          setChoque((c) => c ?? Date.now());
        if (rumbo != null) setRumboCoche(rumbo);
        const prox = semaforoAdelante(p, rumbo, osm.cercanos, 250);
        setProximo(prox);

        // "Ya está en verde": te vimos esperar en rojo y, según la estimación (confiable), ya cambió
        if (prox && prox.distancia < 40 && v < 0.5) {
          const plan = planesRef.current.get(claveSentido(prox.semaforo.id, prox.sector));
          if (plan && plan.confianza >= 0.6) {
            const est = estadoActual(plan, loc.timestamp);
            if (est.fase === 'rojo') rojoVisto.current = prox.semaforo.id;
            else if (est.fase === 'verde' && rojoVisto.current === prox.semaforo.id && plan.verde - est.restante >= 2) {
              rojoVisto.current = null;
              if (ajustesRef.current.arranque) hablar('Ya está en verde', 'semaforo');
            }
          }
        } else if (v > 2) rojoVisto.current = null;

        // Estadísticas del viaje (para el resumen al terminar)
        const vj = viaje.current;
        if (vj) {
          const t = loc.timestamp;
          if (vj.ultimo && v > 1 && (p.accuracy ?? 0) < 30) vj.metros += distancia(vj.ultimo, p);
          vj.ultimo = p;
          const dt = Math.min(5, (t - vj.ultimoT) / 1000);
          if (v < 0.5) vj.segDetenido += dt;
          if (v < 0.5 && prox && prox.distancia < 80) vj.segSemaforo += dt;
          vj.ultimoT = t;
          if (prox && prox.distancia < 30) vj.semaforos.add(prox.semaforo.id);
        }

        // Cámaras de fotocívicas adelante: aviso visual siempre, por voz una vez (si está activado)
        const cam = camaraAdelante(p, rumbo, 500);
        setCamara(cam);
        if (cam && cam.distancia < 400 && !camarasAvisadas.current.has(cam.camara.id)) {
          camarasAvisadas.current.add(cam.camara.id);
          if (ajustesRef.current.camaras) hablar('Cámara de fotocívicas adelante. Cuida tu velocidad');
        }

        // Cruces con muchos accidentes (los más peligrosos de la ciudad)
        const pel = peligroAdelante(p, rumbo, 300);
        setPeligro(pel);
        if (pel && pel.distancia < 250 && !peligrosAvisados.current.has(pel.cruce.id)) {
          peligrosAvisados.current.add(pel.cruce.id);
          if (ajustesRef.current.peligro) hablar('Precaución: cruce con muchos accidentes');
        }

        // Límite de velocidad: vías primarias (SEMOVI) > zona escolar en horario de clases > última
        // señal vista por Mapillary. Aviso si lo rebasas 3 s seguidos por más de 5 km/h.
        const fecha = new Date(loc.timestamp);
        const senal = memoriaSenal.current.actualizar(p, rumbo);
        const escuela = v > 1.5 ? enZonaEscolar(p, fecha) : null;
        const lim: LimiteActual | null =
          v > 1.5
            ? (limiteEn(p, rumbo) ??
              (escuela ? { vel: 20, nombre: 'Zona escolar', dudoso: true, escolar: true } : senal))
            : null;
        if (escuela && lim?.escolar && v * 3.6 > 30) {
          const k = `esc-${escuela.latitude}-${escuela.longitude}`;
          if (!avisadosCamino.current.has(k)) {
            avisadosCamino.current.add(k);
            if (ajustesRef.current.velocidad) hablar('Zona escolar: veinte kilómetros por hora');
          }
        }
        setLimite((prev) =>
          prev?.vel === lim?.vel && prev?.dudoso === lim?.dudoso && prev?.escolar === lim?.escolar ? prev : lim,
        );
        if (lim && v * 3.6 > lim.vel + 5) {
          excesoDesde.current ??= loc.timestamp;
          if (
            loc.timestamp - excesoDesde.current > 3000 &&
            loc.timestamp - ultimoAvisoExceso.current > 60000 &&
            !lim.dudoso &&
            ajustesRef.current.velocidad
          ) {
            ultimoAvisoExceso.current = loc.timestamp;
            hablar(`El límite aquí es de ${lim.vel}`);
          }
        } else excesoDesde.current = null;

        // En el camino: topes, tianguis puestos y, si llueve, sitios que se encharcan
        const avisos: string[] = [];
        const avisar = (id: string, texto: string) => {
          if (avisadosCamino.current.has(id)) return;
          avisadosCamino.current.add(id);
          if (ajustesRef.current.camino) hablar(texto, 'camino');
        };
        const moto = ajustesRef.current.vehiculo === 'moto';
        // El límite baja adelante (p. ej. de 60 a 40): aviso antes de llegar, no cuando ya lo rebasaste
        if (lim && !lim.dudoso && rumbo != null && v > 3) {
          const adel = limiteEn(desplazar(p, rumbo, Math.max(120, v * 8)), rumbo);
          if (adel && !adel.dudoso && adel.vel < lim.vel && v * 3.6 > adel.vel + 5) {
            avisos.push(`⬇️ El límite baja a ${adel.vel} km/h adelante`);
            const k = `baja-${adel.nombre}-${adel.vel}`;
            if (!avisadosCamino.current.has(k)) {
              avisadosCamino.current.add(k);
              if (ajustesRef.current.velocidad) hablar(`El límite baja a ${adel.vel} adelante`);
            }
          }
        }
        const tope = v > 2 ? TOPES.adelante(p, rumbo, 120, { cono: 20, junto: 10 }) : null;
        if (tope) {
          avisos.push(
            `🔶 Tope en ${tope.distancia < 30 ? 'unos metros' : `${Math.round(tope.distancia / 10) * 10} m`}`,
          );
          if (v * 3.6 > (moto ? 15 : 30) && tope.distancia < (moto ? 120 : 100)) avisar(tope.item.id, 'Tope adelante');
        }
        const tia =
          v > 1 ? TIANGUIS.adelante(p, rumbo, 300, { cono: 35, filtro: (t) => tianguisActivo(t, fecha) }) : null;
        if (tia) {
          avisos.push(
            `🛒 Tianguis en ${metrosRedondos(tia.distancia)} m${tia.item.calle && !tia.item.calle.dudoso ? ' · calle posiblemente cerrada' : ''}`,
          );
          avisar(tia.item.id, 'Tianguis adelante: la calle puede estar cerrada');
        }
        const enc = climaRef.current?.lloviendo && v > 1 ? encharcamientoAdelante(p, rumbo) : null;
        if (enc) {
          avisos.push(
            enc.distancia === 0 ? '🌧️ Zona que se encharca' : `🌧️ Encharcamiento en ${metrosRedondos(enc.distancia)} m`,
          );
          avisar(enc.sitio.id, 'Precaución: adelante hay una zona que se encharca con lluvia');
        }
        // Baches que varios conductores ya sintieron (en días distintos)
        const bache =
          ajustesRef.current.baches && v > 3
            ? capaBaches().adelante(p, rumbo, moto ? 220 : 150, { cono: 15, junto: 8 })
            : null;
        if (bache) {
          avisos.push(`🕳️ Bache en ${bache.distancia < 30 ? 'unos metros' : `${metrosRedondos(bache.distancia)} m`}`);
          if (bache.distancia < (moto ? 200 : 120)) avisar(bache.item.id, 'Bache adelante');
        }
        // Marchas, rodadas y eventos masivos que están ocurriendo ahora (agenda SSC)
        const { agenda: ag, capa: capaM } = agendaRef.current;
        const mov =
          ag && v > 1
            ? capaM.adelante(p, rumbo, 700, {
                cono: 35,
                junto: 80,
                filtro: (m) => estorba(m) && activa(m, ag.fecha, loc.timestamp),
              })
            : null;
        if (mov) {
          const m = mov.item;
          const que = m.tipo === 'rodada' ? 'Rodada ciclista' : m.tipo === 'evento' ? 'Evento masivo' : 'Marcha';
          avisos.push(`${iconoMovilizacion(m)} ${que} ${mov.distancia < 80 ? 'aquí' : `a ${metrosRedondos(mov.distancia)} m`}`);
          avisar(
            m.id,
            m.tipo === 'rodada'
              ? 'Adelante hay una rodada ciclista: puede haber calles cerradas'
              : m.tipo === 'evento'
                ? 'Adelante hay un evento masivo: puede haber mucho tránsito'
                : 'Adelante hay una marcha o concentración: puede haber cierres',
          );
        }
        // Zonas con robos a automovilistas (opcional): de noche, recordar seguros y ventanas
        const robo =
          ajustesRef.current.robos && v > 1 && esDeNoche(fecha)
            ? (ZONAS_ROBO.cerca(p, 200).sort((a, b) => a.distancia - b.distancia)[0] ?? null)
            : null;
        if (robo) {
          avisos.push('🚨 Zona con robos: seguros y ventanas arriba');
          avisar(robo.item.id, 'Zona con robos a automovilistas: sube las ventanas y pon los seguros');
        }
        setAvisosCamino((prev) => (prev.join('|') === avisos.join('|') ? prev : avisos));

        // Navegación: avance, voz, desvíos y llegada
        const nav = navegador.current;
        if (nav) {
          const pr = nav.actualizar(p);
          setProgreso(pr);
          const comp = compartidoRef.current;
          if (comp && !pr.llego) {
            // La hora de llegada que ve quien recibe el enlace incluye la espera en los semáforos que faltan
            actualizarCompartido(comp, p, Date.now() + queFalta(pr) * 1000, pr.restante);
          }
          anunciarManiobra(pr, v);
          // Parada hecha: estás junto a ella, o ya pasaste el punto de la ruta donde quedaba
          const [escala, ...demas] = escalasRef.current;
          if (escala) {
            const enRuta = nav.ruta.pasos.filter((s) => s.tipo === 'parada');
            const esc = enRuta[enRuta.length - escalasRef.current.length];
            if (distancia(p, escala) < 80 || (!!esc && !pr.fueraDeRuta && pr.a > esc.a + 30)) {
              ponerEscalas(demas);
              setAviso(`Parada: ${escala.nombre}`);
            }
          }
          if (pr.fueraDeRuta) recalcular(p, rumbo);
          // Ya casi llegas y vas despacio (buscando lugar): te dice dónde dejar el auto
          if (destinoRef.current && (pr.llego || (pr.restante < 250 && v < 4))) abrirHojaLlegada(destinoRef.current);
          if (pr.llego) {
            const vm = viajeMedido.current;
            viajeMedido.current = null;
            if (vm) completarViaje(vm.t, (Date.now() - vm.t) / 1000, vm.est).then(setViajesHechos);
            hablar('Llegaste a tu destino', 'ruta');
            if (compartidoRef.current) terminarCompartido(compartidoRef.current);
            setCompartido(null);
            setAviso(`Llegaste a ${destinoRef.current?.nombre ?? 'tu destino'}`);
            navegador.current = null;
            setNavegando(false);
            setProgreso(null);
            setSemRuta([]);
            setDestino(null);
            destinoRef.current = null;
            ponerEscalas([]);
            // Ya llegaste: el modo manejo se apaga solo cuando dejes el auto (10 min sin moverte)
            setAutomatico(true);
          }
        }

        // Cámara: inclinada y mirando hacia adelante, como en las apps de navegación.
        // Si moviste el mapa para ver otra cosa, no te lo quita; vuelve sola tras un rato en marcha.
        if (!siguiendoRef.current && !opcionesRef.current && v > 2 && Date.now() - ultimoGesto.current > VOLVER_A_SEGUIR)
          seguir(true);
        if (siguiendoRef.current) {
          const adelante = rumbo != null ? desplazar(p, rumbo, v > 8 ? 120 : 60) : p;
          mapa.current?.animateCamera(camaraManejo(adelante, rumbo ?? 0, v, ajustesRef.current.vista3d), {
            duration: 900,
          });
        }
        // Un manejo que empezó solo, también termina solo tras 10 min sin moverse
        if (v > 1) quietoDesde.current = null;
        else quietoDesde.current ??= loc.timestamp;
        if (automatico && !navegador.current && quietoDesde.current && loc.timestamp - quietoDesde.current > QUIETO_FIN)
          terminarManejo();
      },
    ).then((s) => {
      if (activo) sub = s;
      else s.remove();
    });
    return () => {
      activo = false;
      sub?.remove();
      setProximo(null);
      setVelocidad(0);
    };
  }, [manejando, modo, automatico]);

  // ---------- Acelerómetro al manejar: baches (golpes cortos) y posible choque (golpe muy fuerte) ----------
  // Un bache solo cuenta si vas a más de 15 km/h, con buena señal de GPS y lejos de un tope conocido.
  // En moto no se detectan baches: el teléfono en el manubrio vibra demasiado.
  useEffect(() => {
    if (!manejando || !(ajustes.baches || ajustes.choque)) return;
    let sub: { remove: () => void } | null = null;
    let vivo = true;
    const detector = new DetectorBaches();
    Accelerometer.isAvailableAsync()
      .then((ok) => {
        if (!ok || !vivo) return;
        Accelerometer.setUpdateInterval(50);
        sub = Accelerometer.addListener(({ x, y, z }) => {
          const t = Date.now();
          const u = ultimaPos.current;
          const a = ajustesRef.current;
          if (a.choque) detectorChoque.current.medir(t, x, y, z, u && t - u.t < 3000 ? u.v : 0);
          if (!a.baches || a.vehiculo === 'moto') return;
          if (detector.medir(t, x, y, z) == null) return;
          if (!u || t - u.t > 3000 || u.v < 4.2 || (u.p.accuracy ?? 99) > 20) return;
          // El golpe ocurrió ~0.3 s antes de confirmarse; se adelanta la última posición del GPS a ese instante
          const metros = u.v * Math.max(0, (t - 300 - u.t) / 1000);
          const pos = rumboSuave.current != null && metros > 0 ? desplazar(u.p, rumboSuave.current, metros) : u.p;
          if (TOPES.cerca(pos, 25).length) return;
          if (ultimoGolpe.current && distancia(ultimoGolpe.current, pos) < 20) return;
          ultimoGolpe.current = { latitude: pos.latitude, longitude: pos.longitude };
          guardarGolpe({ latitude: pos.latitude, longitude: pos.longitude, t: t - 300 });
        });
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
      sub?.remove();
    };
  }, [manejando, ajustes.baches, ajustes.choque]);

  // Zona de interés para bajar datos de otros: 1.5 km alrededor al manejar
  useEffect(() => {
    if (!posicion) return;
    const cerca = osm.cercanos(posicion, 1500).map((s) => s.id);
    idsInteres.current = [...new Set([...cerca, ...idsInteres.current])].slice(0, 300);
    const g = 0.015;
    zonaInteres.current = [
      posicion.latitude - g,
      posicion.longitude - g,
      posicion.latitude + g,
      posicion.longitude + g,
    ];
  }, [Math.round((posicion?.latitude ?? 0) * 200), Math.round((posicion?.longitude ?? 0) * 200)]);

  // Semáforos que vienen en la ruta (navegando)
  const planDe = (s: SemaforoEnRuta) => planes.get(claveSentido(s.semaforo.id, s.sector));
  const proximosRuta: SemaforoProximo[] = progreso
    ? semRuta
        .filter((s) => s.a > progreso.a - 5)
        .slice(0, 4)
        .map((s) => {
          const plan = planDe(s);
          return {
            id: s.semaforo.id,
            distancia: Math.max(0, s.a - progreso.a),
            plan,
            estado: plan && ahora < plan.validoHasta ? estadoActual(plan, ahora) : null,
          };
        })
    : [];
  const esperaRestante = progreso
    ? semRuta.filter((s) => s.a > progreso.a).reduce((t, s) => t + esperaEn(s), 0)
    : 0;

  const planProximo =
    navegando && proximosRuta[0]
      ? proximosRuta[0].plan
      : proximo
        ? planes.get(claveSentido(proximo.semaforo.id, proximo.sector))
        : undefined;
  const estadoProximo = planProximo && ahora < planProximo.validoHasta ? estadoActual(planProximo, ahora) : null;
  const idProximo = navegando && proximosRuta[0] ? proximosRuta[0].id : proximo?.semaforo.id;
  const distProximo = navegando && proximosRuta[0] ? proximosRuta[0].distancia : proximo?.distancia;

  // Consejo: detenido en rojo → en cuántos verdes pasas; en movimiento → onda verde
  const onda = manejando && distProximo != null ? consejoOndaVerde(planProximo, ahora, distProximo, velocidad) : null;
  const rondas =
    manejando && velocidad < 0.5 && estadoProximo?.fase === 'rojo' && distProximo != null && distProximo < 200
      ? rondasDeEspera(planProximo, distProximo)
      : null;
  // Navegando se conoce la ruta: onda verde para varios semáforos seguidos
  const corredor =
    manejando && navegando && progreso
      ? ondaCorredor(
          semRuta.filter((s) => s.a > progreso.a).map((s) => ({ distancia: s.a - progreso.a, plan: planDe(s) })),
          ahora,
          velocidad,
          limite && !limite.dudoso ? limite.vel : null,
        )
      : null;
  const consejo =
    rondas != null ? textoRondas(rondas) : corredor ? textoCorredor(corredor) : onda ? textoConsejo(onda) : null;
  const fallaProxima: PosibleFalla | undefined =
    manejando && idProximo && distProximo != null && distProximo < 400 ? fallas.get(cruceDe(idProximo)) : undefined;
  const alertaCamara = camara ? `📷 Fotocívica en ${metrosRedondos(camara.distancia)} m` : null;
  const alertaPeligro = peligro
    ? peligro.distancia < 25
      ? '⚠️ Estás en un cruce peligroso'
      : `⚠️ Cruce peligroso en ${metrosRedondos(peligro.distancia)} m`
    : null;
  const alertaFalla = fallaProxima ? '⚠️ Semáforo posiblemente apagado o en intermitente: cruza con precaución' : null;
  const alertas = [alertaFalla, alertaCamara, alertaPeligro, ...avisosCamino].filter((a): a is string => !!a);
  const limiteVista: Limite | null = limite
    ? { vel: limite.vel, exceso: velocidad * 3.6 > limite.vel + 5, escolar: limite.escolar }
    : null;
  const noche = ajustes.noche && (clima ? !clima.esDeDia : esDeNochePorHora(new Date(ahora)));
  const llegada = useMemo(() => (destino ? infoLlegada(destino) : null), [destino]);
  const combustible = ajustes.combustible;
  const gasBarata = useMemo(
    () => (ubicacionAprox ? gasolinaBarata(ubicacionAprox, combustible) : null),
    [ubicacionAprox, combustible, versionPrecios],
  );
  const hnc = estadoHoyNoCircula(
    { digito: ajustes.placa, holograma: ajustes.holograma },
    new Date(ahora),
    contingencia,
  );
  const revisadaEn = estadoConting.revisadaEn;
  const contingenciaVigente = revisadaEn != null && ahora - revisadaEn < VIGENCIA;
  const circula = !ajustesListos
    ? TARJETA_CARGANDO
    : tarjetaCircula(
        { digito: ajustes.placa, holograma: ajustes.holograma },
        hnc,
        contingencia,
        contingenciaVigente ? 'confirmada' : estadoConting.fallo ? 'sinDato' : 'revisando',
        new Date(ahora),
        revisadaEn,
      );
  // Manejando y no circulas: se avisa al empezar y también si cambia a medio viaje (dan las 5:00 o sale un boletín)
  const noCirculas = hnc.restringidoAhora;
  const porContingencia = hnc.porContingencia;
  useEffect(() => {
    if (!manejando || !noCirculas) return;
    const hoy = new Date().toDateString();
    if (hncAvisado.current === hoy) return;
    hncAvisado.current = hoy;
    setTimeout(
      () =>
        setAviso(
          porContingencia
            ? '🌫️ Contingencia ambiental: hoy no circulas (Doble Hoy No Circula)'
            : '🚫 Hoy no circulas (Hoy No Circula, 5:00 a 22:00)',
        ),
      6500,
    );
    hablar(
      porContingencia
        ? 'Atención: hay contingencia ambiental y según tu placa hoy no circulas'
        : 'Atención: según tu placa, hoy no circulas',
    );
  }, [manejando, noCirculas, porContingencia]);
  const diaHoy = fechaHoy;
  const horaNotas = Math.floor(ahora / 300000); // cada 5 min
  // eslint-disable-next-line react-hooks/exhaustive-deps -- horaNotas hace que se revise cada 5 min
  const rutinaActual = useMemo(() => rutinaAhora(rutinasHechas, new Date(), ubicacionAprox), [rutinasHechas, ubicacionAprox, horaNotas]);
  const [hoyRutina, setHoyRutina] = useState<{ nombre: string; texto: string } | null>(null);
  const infoDeRef = useRef(infoDe);
  useEffect(() => {
    infoDeRef.current = infoDe;
  });
  // ¿Hoy tu viaje de siempre va más lento? Se calcula la ruta de hoy (marchas, lluvia, tianguis, semáforos)
  useEffect(() => {
    if (!rutinaActual || !ubicacionAprox || manejando) return;
    let vivo = true;
    calcularRutas(ubicacionAprox, rutinaActual)
      .then(([ruta]) => {
        if (!vivo || !ruta) return;
        const i = infoDeRef.current(ruta);
        const sinTrafico = i.ruta.duracion + i.espera;
        // Si ya se midió cuánto tardas, compararHoy aplica eso; si no, el tráfico de siempre a esta hora
        const hoy = rutinaActual.factor ? sinTrafico : conTrafico(sinTrafico, new Date(), ritmoRef.current);
        const h = compararHoy(rutinaActual, hoy, {
          marchas: i.marchas.length,
          tianguis: i.tianguis,
          lluvia: i.lluvia,
        });
        setHoyRutina({ nombre: rutinaActual.nombre, texto: textoHoy(h) });
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [rutinaActual, ubicacionAprox, manejando]);
  // Cuánto tardas en llegar a tus lugares y a qué hora salir para llegar a tiempo
  const sinPermisoAvisado = useRef(false);
  const viajesLugares = useViajesLugares({
    lugares: misLugares.lugares,
    ubicacion: ubicacionAprox,
    activo: ajustesListos && !manejando && !destino,
    ahora,
    auto: { digito: ajustes.placa, holograma: ajustes.holograma },
    contingencia,
    estimar: async (desde, hasta) => {
      const [ruta] = await calcularRutas(desde, hasta);
      if (!ruta) return null;
      const i = infoDeRef.current(ruta);
      const base = i.ruta.duracion + i.espera;
      const seg = i.total;
      return { seg, dura: (llegada) => tiempoParaLlegar(base, hasta, llegada), extra: extraHoy(seg, { marchas: i.marchas.length, tianguis: i.tianguis, lluvia: i.lluvia }) };
    },
    onSinPermiso: () => {
      if (sinPermisoAvisado.current) return;
      sinPermisoAvisado.current = true;
      setAviso('Activa las notificaciones de MapCity para avisarte cuándo salir');
    },
  });
  const accesos: Acceso[] = [
    ...(['casa', 'trabajo'] as const).map((id) => misLugares.lugares.find((l) => l.id === id) ?? id),
    ...misLugares.lugares.filter((l) => l.id !== 'casa' && l.id !== 'trabajo'),
  ].map((l) => {
    if (typeof l === 'string')
      return { id: l, nombre: NOMBRE_FIJO[l], icono: l, color: COLORES_LUGAR[7], texto: 'Agregar', onPress: () => agregarLugar(l) };
    const { id, latitude, longitude, nombre, detalle, icono, color } = l;
    const aqui = !!ubicacionAprox && distancia(ubicacionAprox, l) < AQUI;
    const s = viajesLugares.tiempos[id];
    return {
      id,
      nombre,
      icono,
      color,
      texto: aqui ? 'Estás aquí' : s ? `~${formatoDuracion(s)}` : '',
      onPress: aqui ? undefined : () => elegirDestino({ latitude, longitude, nombre, detalle }),
    };
  });
  const semana = useMemo(() => resumenSemana(medidos), [medidos, diaHoy]);
  const notas = useMemo((): Nota[] => {
    const n: Nota[] = recordatorios({ digito: ajustes.placa, holograma: ajustes.holograma }, new Date()).map((r) => ({
      icono: 'calendario',
      texto: r.texto,
      urgente: r.urgente,
    }));
    for (const p of pendientesAuto(mantenimiento))
      n.push({ icono: 'llave', ...p, onPress: () => setVerAjustes(true) });
    if (estacionado) {
      const d = ubicacionAprox ? distancia(ubicacionAprox, estacionado) : null;
      const h = new Date(estacionado.t);
      n.unshift({
        icono: 'coche',
        texto: `Tu auto${d != null && d > 30 ? ` a ${d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`}` : ''} · desde las ${h.getHours()}:${String(h.getMinutes()).padStart(2, '0')}${
          parquimetro && parquimetro > Date.now()
            ? ` · parquímetro hasta las ${new Date(parquimetro).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}`
            : estacionado.parquimetro
              ? ' · zona de parquímetros'
              : ''
        }`,
        urgente: !!parquimetro && parquimetro > Date.now() && parquimetro - Date.now() < 15 * 60000,
        onPress: () => opcionesEstacionado(),
      });
    }
    const px = viajesLugares.proxima;
    // Si ese lugar ya tiene su aviso de "sal a tiempo", no se repite como viaje de siempre
    const rutina = rutinaActual && px && distancia(rutinaActual, px.lugar) < 300 ? null : rutinaActual;
    if (px) {
      const faltan = px.salida.getTime() - Date.now();
      n.unshift({
        icono: 'reloj',
        texto: `${faltan > 60000 ? `Sal a las ${horaCorta(px.salida)}` : 'Sal ya'} para llegar a ${px.lugar.nombre} a las ${horaCorta(px.llegada)}`,
        urgente: faltan < 10 * 60000,
        onPress: () => {
          const { latitude, longitude, nombre, detalle } = px.lugar;
          elegirDestino({ latitude, longitude, nombre, detalle });
        },
      });
    }
    if (rutina)
      n.unshift({
        icono: 'brujula',
        texto:
          hoyRutina?.nombre === rutina.nombre
            ? `¿Vas a ${rutina.nombre}? ${hoyRutina.texto}. Ver la ruta`
            : `¿Vas a ${rutina.nombre}? Sueles salir a las ${textoHora(rutina.min)}. Ver la ruta de hoy`,
        onPress: () =>
          elegirDestino({
            latitude: rutina.latitude,
            longitude: rutina.longitude,
            nombre: rutina.nombre,
            detalle: 'Viaje de siempre',
          }),
      });
    if (agenda) {
      const t = Date.now();
      const pendientes = agenda.eventos.filter((e) => estorba(e) && ventana(e, agenda.fecha)[1] >= t);
      const ahoraMismo = pendientes.filter((e) => activa(e, agenda.fecha, t)).length;
      if (pendientes.length)
        n.push({
          icono: 'marcha',
          texto: ahoraMismo
            ? `${ahoraMismo} marchas o eventos ocurriendo ahora · ${pendientes.length} en el día (SSC)`
            : `${pendientes.length} marchas o eventos más tarde hoy (agenda SSC)`,
        });
    }
    if (semana && new Date().getDay() === 1 && !manejando)
      // Los lunes, el resumen de la semana que pasó
      n.push({ icono: 'trofeo', texto: textoSemana(semana), onPress: () => Alert.alert('Tus últimos 7 días', detalleSemana(semana)) });
    return n;
  }, [diaHoy, horaNotas, ajustes.placa, ajustes.holograma, agenda, estacionado, rutinaActual, hoyRutina, ubicacionAprox, parquimetro, semana, manejando, mantenimiento, viajesLugares.proxima]);

  /** ¿Cuánto pagaste de parquímetro? Avisa 10 min antes de que se venza (notificación local). */
  const elegirParquimetro = () => {
    const programar = (min: number) =>
      programarParquimetro(min)
        .then((vence) => {
          setParquimetro(vence);
          setAviso(
            vence
              ? `Te aviso a las ${new Date(vence - (min > 12 ? 10 * 60000 : 0)).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}`
              : 'Activa las notificaciones de MapCity para recibir el aviso',
          );
        })
        .catch(() => undefined);
    Alert.alert('Parquímetro', '¿Cuánto tiempo pagaste? Te aviso 10 minutos antes de que se venza.', [
      { text: '30 min', onPress: () => programar(30) },
      { text: '1 hora', onPress: () => programar(60) },
      { text: '2 horas', onPress: () => programar(120) },
      { text: '3 horas', onPress: () => programar(180) },
      ...(parquimetro
        ? [
            {
              text: 'Quitar el aviso',
              style: 'destructive' as const,
              onPress: () => {
                cancelarParquimetro();
                setParquimetro(null);
              },
            },
          ]
        : []),
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  /** Opciones al tocar "Tu auto": verlo en el mapa, qué hacer si no está, u olvidarlo. */
  const opcionesEstacionado = () => {
    const e = estacionado;
    if (!e) return;
    Alert.alert(
      'Tu auto',
      e.parquimetro ? 'Quedó en zona de parquímetros: revisa que tu tiempo no se haya vencido.' : 'Donde terminaste de manejar.',
      [
        {
          text: 'Ver en el mapa',
          onPress: () =>
            mapa.current?.animateToRegion({ ...e, latitudeDelta: 0.004, longitudeDelta: 0.004 }, 600),
        },
        {
          text: '¿No está?',
          onPress: () =>
            Alert.alert(
              '¿Grúa o robo?',
              'Locatel te dice si lo llevaron a un depósito (corralón). Si no está ahí, repórtalo al 911.',
              [
                { text: 'Locatel', onPress: () => Linking.openURL(`tel:${LOCATEL}`).catch(() => undefined) },
                { text: '911', onPress: () => Linking.openURL('tel:911').catch(() => undefined) },
                { text: 'Cancelar', style: 'cancel' },
              ],
            ),
        },
        {
          text: parquimetro ? 'Cambiar aviso del parquímetro' : 'Avisarme del parquímetro',
          onPress: () => elegirParquimetro(),
        },
        {
          text: 'Olvidar',
          style: 'destructive',
          onPress: () => {
            borrarEstacionado();
            setEstacionado(null);
            cancelarParquimetro();
            setParquimetro(null);
          },
        },
      ],
      { cancelable: true },
    );
  };

  // Pantalla del auto (Android Auto): el mismo resumen que el panel del teléfono
  const maniobraTexto = progreso ? `${textoManiobra(progreso.paso)} en ${Math.round(progreso.distanciaPaso)} m` : '';
  useEffect(() => {
    if (!autoDisponible) return;
    if (!manejando) {
      actualizarAuto({ fase: null, grande: 'MapCity', titulo: 'Abre MapCity en tu teléfono para empezar' });
      return;
    }
    actualizarAuto({
      fase: estadoProximo?.fase ?? null,
      grande: estadoProximo
        ? estadoProximo.fase === 'rojo' && estadoProximo.restante <= SEG_ATENTO
          ? 'ATENTO'
          : textoEstado(estadoProximo)
        : distProximo != null
          ? 'SIN DATOS'
          : '—',
      titulo: distProximo != null ? `Semáforo a ${Math.round(distProximo)} m` : 'Sin semáforo adelante',
      detalle: limite ? `Límite ${limite.vel} km/h${limite.escolar ? ' (zona escolar)' : ''}` : '',
      consejo: consejo ?? '',
      alerta: sinIcono(avisoPrincipal(alertas) ?? ''),
      maniobra: maniobraTexto,
    });
  });

  // Voz (opcional): "baja a X km/h" una vez por semáforo (para varios seguidos si se conoce la ruta)
  const kmhCorredor = corredor && !corredor.aTuVelocidad ? corredor.kmh : null;
  const kmhOnda = onda?.tipo === 'reduce' ? onda.kmh : null;
  useEffect(() => {
    if (!manejando || !ajustes.voz || !idProximo || (kmhCorredor == null && kmhOnda == null)) return;
    if (consejoAvisado.current === idProximo) return;
    consejoAvisado.current = idProximo;
    hablar(
      kmhCorredor != null
        ? `Onda verde: a ${kmhCorredor} pasas ${corredor?.verdes ?? 2} semáforos en verde`
        : `Baja a ${kmhOnda} y llegas en verde`,
      'semaforo',
    );
  }, [manejando, ajustes.voz, kmhCorredor, kmhOnda, idProximo]);

  // Semáforo que parece apagado: aviso por voz una vez (con los avisos de cruces peligrosos)
  useEffect(() => {
    if (!fallaProxima || fallaAvisada.current === fallaProxima.semaforoId) return;
    fallaAvisada.current = fallaProxima.semaforoId;
    if (ajustes.peligro) hablar('Precaución: el semáforo de adelante parece apagado');
  }, [fallaProxima?.semaforoId]);

  // Empieza a llover mientras manejas
  useEffect(() => {
    if (manejando && clima?.lloviendo) setAviso('🌧️ Está lloviendo: te aviso de las zonas que se encharcan');
  }, [manejando, clima?.lloviendo]);

  // Aviso por voz (opcional): una sola vez por parada, redondeado, nunca en los últimos segundos
  useEffect(() => {
    if (!manejando || !ajustes.voz) return;
    if (velocidad > 3) {
      anunciado.current = false;
      return;
    }
    if (
      velocidad < 0.5 &&
      !anunciado.current &&
      planProximo &&
      planProximo.confianza >= 0.5 &&
      estadoProximo?.fase === 'rojo' &&
      estadoProximo.restante > 8
    ) {
      anunciado.current = true;
      const aprox = Math.max(5, Math.round(estadoProximo.restante / 5) * 5);
      const fila = rondas != null && rondas >= 2 ? `. Hay fila, pasarás en unos ${rondas} verdes` : '';
      hablar(`Rojo. Cambia en unos ${aprox} segundos${fila}`, 'semaforo');
    }
  }, [manejando, ajustes.voz, velocidad, planProximo, estadoProximo]);

  // ---------- Mapa ----------
  const lineaNavegando = navegador.current?.ruta.linea ?? null;
  const capas = useCapasVisibles({
    navegando,
    lineaNavegando,
    opciones,
    elegida,
    clima,
    ajustes,
    destino,
    manejando,
    region,
    detectados,
    aprendiendo,
    ahora,
    versionPrecios,
    agenda,
    capaMov,
    versionRemota,
    semRuta,
    progreso,
    llegada,
  });
  const { enPantalla } = capas;

  // Al mover el mapa, baja los datos compartidos de lo que está en pantalla
  useEffect(() => {
    if (region.latitudeDelta > 0.1) return;
    const ids = enPantalla.slice(0, 300).map((s) => s.id);
    idsInteres.current = [...new Set([...ids, ...idsInteres.current])].slice(0, 300);
    zonaInteres.current = mitad(region);
    // Manejando, la región cambia cada segundo: basta con sincronizar cada 15 s (además del minuto)
    if (Date.now() - ultimaSincronia.current < 15000) return;
    ultimaSincronia.current = Date.now();
    sincronizar();
  }, [enPantalla]);

  const cambiarAjuste = (cambio: Partial<Ajustes>) => {
    const a = { ...ajustes, ...cambio };
    setAjustes(a);
    guardarAjustes(a);
    if (cambio.flujo !== undefined) olvidarPendientes();
    if (cambio.frecuentes === false) {
      borrarViajes();
      setViajesHechos([]);
    }
  };

  // ---------- Verificentros en el mapa ----------
  const verVerificentros = async () => {
    setVerAjustes(false);
    soltarSeleccion();
    let p: { latitude: number; longitude: number };
    try {
      p = await ubicacionActual();
    } catch {
      p = ubicacionAprox ?? region;
    }
    const cercanos = verificentrosPorCercania(p);
    setVerificentroElegido(null);
    setVerificentros(cercanos);
    mapa.current?.fitToCoordinates([p, ...cercanos.slice(0, 3).map((c) => c.lugar)], {
      edgePadding: { top: 170, right: 60, left: 60, bottom: 380 },
      animated: true,
    });
  };
  const elegirVerificentro = (v: Verificentro | null) => {
    setSeleccionado(null);
    setGasElegida(null);
    misLugares.elegir(null);
    setVerificentroElegido(v);
    if (v) mapa.current?.animateCamera({ center: { latitude: v.latitude, longitude: v.longitude } }, { duration: 400 });
  };
  const verificentrosVisibles = useMemo(
    () =>
      verificentros && !destino && !manejando
        ? verificentros.map((c) => c.lugar).filter((v) => v.id === verificentroElegido?.id || enRegion(region, v)).slice(0, 60)
        : SIN_VERIFICENTROS,
    [verificentros, verificentroElegido, region, destino, manejando],
  );

  // ---------- Agregar un semáforo que falta (nunca mientras se maneja) ----------
  const empezarAgregar = async () => {
    setResumen(null);
    setSeleccionado(null);
    setAgregando(true);
    try {
      const cam = await mapa.current?.getCamera();
      const centro = cam?.center ?? (await ubicacionActual());
      mapa.current?.animateCamera(
        { center: centro, heading: 0, pitch: 0, zoom: 18.5, altitude: 350 },
        { duration: 500 },
      );
    } catch {
      // sin ubicación: se queda donde está el mapa
    }
  };
  const confirmarAgregar = async () => {
    const centro = await mapa.current?.centroPantalla().catch(() => null);
    if (!centro) return;
    setGuardandoSemaforo(true);
    const r = await agregarSemaforo(centro);
    setGuardandoSemaforo(false);
    if (r.tipo === 'existe') {
      setAviso(`Ya hay un semáforo a ${Math.round(r.distancia)} m de ese punto`);
      setSeleccionado(r.semaforo);
      setAgregando(false);
    } else if (r.tipo === 'agregado') {
      setAviso(
        r.marcas > 1
          ? '🚦 Confirmaste un semáforo que otro usuario agregó. ¡Gracias!'
          : '🚦 Semáforo agregado. ¡Gracias!',
      );
      setVersionRemota((v) => v + 1);
      setAgregando(false);
    } else setAviso(r.mensaje);
  };

  // ---------- Tus lugares: Casa, Trabajo y los que agregues ----------
  const verDeCerca = (p: { latitude: number; longitude: number }, duration = 600) =>
    mapa.current?.animateCamera(
      { center: { latitude: p.latitude, longitude: p.longitude }, heading: 0, pitch: 0, zoom: 18.5, altitude: 350 },
      { duration },
    );
  const soltarSeleccion = () => {
    setResumen(null);
    setSeleccionado(null);
    setGasElegida(null);
    setVerificentros(null);
    setAgregando(false);
    misLugares.elegir(null);
  };
  const agregarLugar = async (id: Fijo | null) => {
    soltarSeleccion();
    let p: { latitude: number; longitude: number };
    try {
      p = await ubicacionActual();
    } catch {
      p = region;
    }
    misLugares.agregar(id, p);
    verDeCerca(p);
  };
  const moverLugar = (l: LugarGuardado, desdeHoja: boolean) => {
    soltarSeleccion();
    misLugares.mover(l, desdeHoja);
    verDeCerca(l);
  };
  const guardarDestino = () => {
    if (!destino) return;
    const { latitude, longitude, nombre, detalle } = destino;
    cancelarDestino();
    soltarSeleccion();
    const enMapa = nombre === 'Punto en el mapa';
    misLugares.agregar(null, { latitude, longitude }, { nombre: enMapa ? '' : nombre.slice(0, 30), detalle: enMapa ? '' : detalle });
    verDeCerca({ latitude, longitude });
  };
  const confirmarLugar = async () => {
    const p = await mapa.current?.centroPantalla().catch(() => null);
    if (p) await misLugares.confirmarPunto(p);
  };
  // Al empezar a manejar se deja de editar: la cámara sigue al coche y la pantalla se bloquea
  const { cancelar: cancelarLugar } = misLugares;
  useEffect(() => {
    if (manejando) cancelarLugar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manejando]);

  const recentrar = () => {
    seguir(true);
    const u = ultimaPos.current;
    if (u)
      mapa.current?.animateCamera(
        camaraManejo(desplazar(u.p, rumboCoche, u.v > 8 ? 120 : 60), rumboCoche, u.v, ajustesRef.current.vista3d),
        { duration: 700 },
      );
  };

  const centrarEnMi = async () => {
    try {
      const p = await ubicacionActual();
      if (misLugares.ubicando) verDeCerca(p);
      else mapa.current?.animateCamera(camaraVista(p), { duration: 600 });
    } catch {
      // sin ubicación
    }
  };

  // Al abrir, el mapa va a donde estás (una vez, y solo si todavía no lo has movido)
  const centradoInicial = useRef(false);
  const mapaListo = !!fuentes || !!errorFuentes;
  useEffect(() => {
    if (centradoInicial.current || !permiso || !mapaListo) return;
    centradoInicial.current = true;
    if (manejando || destinoRef.current) return;
    ubicacionActual()
      .then((p) => {
        if (!ultimoGesto.current && !destinoRef.current)
          mapa.current?.animateCamera(camaraVista(p), { duration: 600 });
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una sola vez, al tener permiso y mapa
  }, [permiso, mapaListo]);

  const bloqueado = manejando && velocidad > V_BLOQUEO;
  const viendoTrafico = traficoPuesto && verTrafico && !bloqueado && !eligiendoParada;
  // Manejando o viendo rutas: mapa sin negocios ni edificios, para que resalten calles y ruta
  const enfoque = manejando || navegando || opciones.length > 0;
  const tema = noche ? NOCHE : OSCURO;
  const modoBuscador = misLugares.ubicando ? 'ubicar' : eligiendoParada ? 'parada' : 'ir';

  if (!fuentes && !errorFuentes) return null;

  return (
    <TemaContexto.Provider value={tema}>
      <View style={styles.container}>
        <Mapa
          ref={mapa}
          initialRegion={region}
          trafico={traficoPuesto}
          margenAbajo={destino && !navegando ? altoPanel : 0}
          noche={noche}
          enfoque={enfoque}
          tresD={ajustes.vista3d}
          mostrarUbicacion={permiso && !manejando}
          resaltar={destino}
          onRegionChangeComplete={setRegion}
          onGesto={() => {
            ultimoGesto.current = Date.now();
            if (siguiendoRef.current) seguir(false);
          }}
          onPress={(c) => {
            if (misLugares.ubicando) return verDeCerca(c, 350);
            setSeleccionado(null);
            setGasElegida(null);
            setVerificentroElegido(null);
            misLugares.elegir(null);
          }}
          onLongPress={(c) =>
            !misLugares.edicion &&
            !navegando &&
            !bloqueado &&
            (eligiendoParada ? agregarEscala : elegirDestino)({
              nombre: 'Punto en el mapa',
              detalle: `${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)}`,
              ...c,
            })
          }
        >
          <CapasMapa
            capas={capas}
            enfoque={enfoque}
            navegando={navegando}
            opciones={opciones}
            elegida={elegida}
            setElegida={setElegida}
            noche={noche}
            progreso={progreso}
            manejando={manejando}
            posicion={posicion}
            rumboCoche={rumboCoche}
            ajustes={ajustes}
            planDe={planDe}
            ahora={ahora}
            mejorPlan={mejorPlan}
            aprendiendo={aprendiendo}
            proximo={proximo}
            fallas={fallas}
            region={region}
            setSeleccionado={setSeleccionado}
            destino={destino}
            estacionado={estacionado}
            gasElegida={gasElegida}
            versionPrecios={versionPrecios}
            setGasElegida={setGasElegida}
            llegada={llegada}
            lugares={misLugares.edicion ? misLugares.lugares.filter((l) => l.id !== misLugares.edicion!.lugar.id) : misLugares.lugares}
            paradas={escalas}
            verificentros={verificentrosVisibles}
            verificentroElegido={verificentroElegido}
            onVerificentro={elegirVerificentro}
            trafico={traficoCalles}
            onLugar={
              manejando || destino || agregando || misLugares.edicion
                ? undefined
                : (l) => {
                    soltarSeleccion();
                    misLugares.elegir(l.id);
                  }
            }
            lineaNavegando={navegando ? lineaNavegando : null}
            lentosNav={lentosNav}
            onAcercar={(r) => mapa.current?.animateToRegion(r)}
          />
        </Mapa>

        {navegando && progreso ? (
          <BannerManiobra progreso={progreso} />
        ) : (
          !bloqueado &&
          (!destino || eligiendoParada) && (
            <Buscador
              key={modoBuscador}
              cerca={posicion ?? ubicacionAprox}
              lugares={misLugares.lugares}
              modo={modoBuscador}
              onCerrar={eligiendoParada ? () => setEligiendoParada(false) : undefined}
              onAbierto={setBuscando}
              onElegir={misLugares.ubicando ? (l) => verDeCerca(l) : eligiendoParada ? agregarEscala : elegirDestino}
              onAjustes={() => setVerAjustes(true)}
              onAgregarLugar={manejando || eligiendoParada ? undefined : agregarLugar}
              onEditarLugar={manejando || eligiendoParada ? undefined : misLugares.editar}
            />
          )
        )}

        {!buscando && manejando && !siguiendo && opciones.length === 0 && (
          <Pressable
            style={[styles.recentrar, { backgroundColor: tema.fondo }, elevacion(tema, 8)]}
            onPress={recentrar}
            accessibilityLabel="Recentrar el mapa en tu coche"
          >
            <Icono nombre="ubicar" tam={18} color={tema.acento} />
            <Text style={[styles.recentrarTexto, { color: tema.texto }]}>Recentrar</Text>
          </Pressable>
        )}

        {!buscando && !manejando && !destino && permiso && (
          <Pressable
            style={[styles.botonUbicar, { backgroundColor: tema.fondo }, elevacion(tema, 6)]}
            onPress={centrarEnMi}
            accessibilityLabel="Centrar en mi ubicación"
          >
            <Icono nombre="ubicar" tam={20} color={tema.acento} />
          </Pressable>
        )}

        {!buscando && !manejando && !destino && !agregando && !misLugares.edicion && (
          <Pressable
            style={[styles.botonUbicar, styles.botonAgregar, { backgroundColor: tema.fondo }, elevacion(tema, 6)]}
            onPress={empezarAgregar}
            accessibilityLabel="Agregar un semáforo que falta"
          >
            <Icono nombre="semaforo" tam={21} color={tema.textoSec} />
            <View style={[styles.botonAgregarMas, { backgroundColor: tema.acento }]}>
              <Icono nombre="mas" tam={10} color="#fff" grosor={3.5} />
            </View>
          </Pressable>
        )}

        {HAY_TRAFICO && !buscando && !bloqueado && !misLugares.edicion && !agregando && (navegando || (!destino && permiso)) && (
          <Pressable
            style={[
              styles.botonUbicar,
              navegando || manejando ? styles.botonTraficoManejo : styles.botonTrafico,
              { backgroundColor: traficoPuesto ? tema.acento : tema.fondo },
              elevacion(tema, 6),
            ]}
            onPress={() => {
              cambiarAjuste({ trafico: !traficoPuesto });
              setAviso(traficoPuesto ? 'Tráfico en vivo apagado' : '🚗 Tráfico en vivo: ámbar es lento y rojo, muy lento');
            }}
            accessibilityLabel={traficoPuesto ? 'Quitar el tráfico en vivo' : 'Ver el tráfico en vivo'}
          >
            <Icono nombre="trafico" tam={21} color={traficoPuesto ? '#fff' : tema.textoSec} />
          </Pressable>
        )}

        {misLugares.ubicando && !bloqueado && <PinCentral lugar={misLugares.edicion!.lugar} />}

        {agregando && (
          <View style={styles.mira} pointerEvents="none">
            <View style={[styles.miraLineaH, { backgroundColor: tema.acento }]} />
            <View style={[styles.miraLineaV, { backgroundColor: tema.acento }]} />
            <View style={[styles.miraCentro, { borderColor: tema.acento }]} />
          </View>
        )}

        {aviso && (
          <View style={styles.avisoFlotante} pointerEvents="none">
            <View style={[styles.avisoFlotanteCaja, { backgroundColor: tema.fondo, borderColor: tema.borde }, elevacion(tema, 6)]}>
              <TextoIcono texto={aviso} color={tema.acento} tam={17} style={[styles.avisoFlotanteTexto, { color: tema.texto }]} />
            </View>
          </View>
        )}

        {/* Mientras el coche se mueve la pantalla no responde al tacto */}
        {bloqueado && (
          <View style={[StyleSheet.absoluteFill, styles.bloqueo]} pointerEvents="box-only">
            <Text style={styles.bloqueoTexto}>En movimiento · pantalla bloqueada</Text>
          </View>
        )}

        {misLugares.ubicando && !bloqueado ? (
          <PanelUbicar
            lugar={misLugares.edicion!.lugar}
            direccion={misLugares.direccion}
            guardando={misLugares.guardando}
            onAqui={confirmarLugar}
            onCancelar={misLugares.cancelarMapa}
          />
        ) : agregando ? (
          <PanelAgregar
            guardando={guardandoSemaforo}
            onAgregar={confirmarAgregar}
            onCancelar={() => setAgregando(false)}
          />
        ) : hojaLlegada && !bloqueado ? (
          <PanelLlegada
            nombre={hojaLlegada.nombre}
            llegada={hojaLlegada.llegada}
            onIr={irAEstacionamiento}
            onCerrar={() => setHojaLlegada(null)}
          />
        ) : navegando && progreso ? (
          <PanelNavegacion
            progreso={progreso}
            semaforos={proximosRuta}
            tiempo={queFalta(progreso)}
            esperaRestante={esperaRestante}
            bloqueado={bloqueado}
            consejo={consejo}
            alertas={alertas}
            limite={limiteVista}
            velocidad={velocidad}
            onTerminar={terminarNavegacion}
            compartiendo={!!compartido}
            onCompartir={compartirDisponible() ? compartirLlegada : undefined}
          />
        ) : destino && !navegando ? (
          <OpcionesRuta
            destino={destino}
            opciones={opciones}
            elegida={elegida}
            cargando={cargandoRuta}
            error={errorRuta}
            onElegir={setElegida}
            onIniciar={iniciarNavegacion}
            onCancelar={cancelarDestino}
            llegada={llegada ? textoLlegada(llegada) : null}
            paradas={escalas}
            eligiendoParada={eligiendoParada}
            onParada={escalas.length < 4 ? () => setEligiendoParada((x) => !x) : undefined}
            onGasolina={escalas.length < 4 && !escalas.some((x) => x.detalle === 'Gasolinera') ? buscarGasolina : undefined}
            onSubirParada={(i) => {
              const xs = [...escalas];
              [xs[i - 1], xs[i]] = [xs[i], xs[i - 1]];
              cambiarEscalas(xs);
            }}
            onQuitarParada={(i) => cambiarEscalas(escalas.filter((_, j) => j !== i))}
            onGuardarLugar={manejando || lugarEn(misLugares.lugares, destino) ? undefined : guardarDestino}
            onTrafico={
              HAY_TRAFICO && !bloqueado
                ? () => {
                    if (!traficoPuesto) cambiarAjuste({ trafico: true });
                    setVerTrafico(true);
                  }
                : undefined
            }
            viendoTrafico={viendoTrafico}
            onVerRutas={() => setVerTrafico(false)}
            onQuitarTrafico={() => {
              cambiarAjuste({ trafico: false });
              setVerTrafico(false);
            }}
            onAlto={setAltoPanel}
          />
        ) : manejando ? (
          <PanelManejo
            alertas={alertas}
            distancia={proximo ? proximo.distancia : null}
            plan={planProximo}
            estado={estadoProximo}
            consejo={consejo}
            limite={limiteVista}
            velocidad={velocidad}
            bloqueado={bloqueado}
            nota={
              (modo === 'fondo' ? 'Midiendo también con la pantalla apagada' : 'Midiendo con la app abierta') +
              (automatico ? ' · se apaga solo si te detienes 10 min' : '')
            }
            onTerminar={terminarManejo}
          />
        ) : resumen ? (
          <PanelResumen resumen={resumen} onCerrar={() => setResumen(null)} onAgregar={empezarAgregar} />
        ) : misLugares.elegido ? (
          <PanelLugar
            lugar={misLugares.elegido}
            distancia={ubicacionAprox ? distancia(ubicacionAprox, misLugares.elegido) : null}
            onIr={() => {
              const { latitude, longitude, nombre, detalle } = misLugares.elegido!;
              misLugares.elegir(null);
              elegirDestino({ latitude, longitude, nombre, detalle });
            }}
            onMover={() => moverLugar(misLugares.elegido!, false)}
            onEditar={() => misLugares.editar(misLugares.elegido!)}
            onCerrar={() => misLugares.elegir(null)}
          />
        ) : gasElegida ? (
          <PanelGasolinera
            estacion={gasElegida}
            distancia={ubicacionAprox ? distancia(ubicacionAprox, gasElegida) : null}
            combustible={combustible}
            onCerrar={() => setGasElegida(null)}
            onIr={() =>
              elegirDestino({
                nombre: tituloGasolinera(gasElegida),
                detalle: `Gasolinera · ${NOMBRE_COMBUSTIBLE[combustible].toLowerCase()} ${
                  gasElegida[combustible] ? `$${gasElegida[combustible].toFixed(2)}` : 'sin precio'
                } (CRE)`,
                latitude: gasElegida.latitude,
                longitude: gasElegida.longitude,
              })
            }
          />
        ) : verificentros && !seleccionado ? (
          <PanelVerificentros
            cercanos={verificentros}
            elegido={verificentroElegido}
            onElegir={elegirVerificentro}
            onIr={(v) => elegirDestino({ nombre: v.nombre, detalle: v.direccion, latitude: v.latitude, longitude: v.longitude })}
            onCerrar={() => setVerificentros(null)}
          />
        ) : seleccionado ? (
          <PanelSemaforo
            semaforo={seleccionado}
            planes={planes}
            medicion={medicion}
            ahora={ahora}
            falla={fallas.get(cruceDe(seleccionado.id))}
            onCerrar={() => setSeleccionado(null)}
          />
        ) : (
          <PanelInicio
            accesos={accesos}
            circula={circula}
            clima={clima}
            onCircula={() => {
              if (circula.tono === 'neutro') revisarCirculaYa();
              else if (circula.tono !== 'acento' && contingencia?.activa && contingencia.boletin)
                Linking.openURL(contingencia.boletin.url).catch(() => undefined);
              else setVerAjustes(true);
            }}
            notas={notas}
            gas={gasBarata}
            combustible={combustible}
            permiso={permiso}
            onManejar={() => empezarManejo(false)}
            onAjustes={() => setVerAjustes(true)}
            onIrGas={() => gasBarata && setGasElegida(gasBarata.estacion)}
          />
        )}

        <PantallaAjustes
          visible={verAjustes}
          ajustes={ajustes}
          info={{
            semaforos: osm.totalBase,
            descubiertos: detectados.length,
            conTiempos: mejorPlan.size,
            aprendiendo: [...aprendiendo].filter((id) => !mejorPlan.has(id)).length,
            propias: eventos.length + paradas.length,
            deOtros: servidorConfigurado ? todos.length - eventos.length : null,
          }}
          semana={semana ? detalleSemana(semana) : null}
          mantenimiento={mantenimiento}
          onMantenimiento={(cambio) => {
            cambiarMantenimiento(cambio)
              .then(setMantenimiento)
              .catch(() => undefined);
          }}
          onVerificentros={verVerificentros}
          onBorrarRecientes={() => {
            borrarRecientes();
            setAviso('Se borraron tus búsquedas recientes');
          }}
          onCambiar={cambiarAjuste}
          onCerrar={() => setVerAjustes(false)}
        />
        <HojaLugar
          lugar={misLugares.edicion?.paso === 'datos' && !bloqueado ? misLugares.edicion.lugar : null}
          nuevo={!!misLugares.edicion?.nuevo}
          otros={misLugares.lugares.filter((l) => l.id !== misLugares.edicion?.lugar.id)}
          onGuardar={misLugares.guardarDatos}
          onMover={(l) => moverLugar(l, true)}
          onEliminar={misLugares.eliminar}
          onCancelar={misLugares.cancelar}
        />
        <AvisoChoque
          desde={choque}
          posicion={ultimaPos.current?.p ?? posicion}
          contacto={ajustes.contacto}
          onBien={() => setChoque(null)}
        />
        {permisoNegado && !verBienvenida && !manejando && <AvisoPermiso onCerrar={() => setPermisoNegado(false)} />}
        <PantallaBienvenida visible={verBienvenida} onContinuar={terminarBienvenida} />
        <StatusBar style="light" />
      </View>
    </TemaContexto.Provider>
  );
}
