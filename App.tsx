import { useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Alert, AppState, Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Accelerometer } from 'expo-sensors';
import { Objetivo, semaforoAdelante } from './src/motor/detector';
import { claveSentido, estadoActual, estimarTodos } from './src/motor/estimador';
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
  PanelManejo,
  PanelResumen,
  PanelSemaforo,
  Nota,
  Resumen,
  tituloGasolinera,
} from './src/ui/paneles';
import { estadoHoyNoCircula, hncEnViaje } from './src/motor/hoyNoCircula';
import { recordatorios } from './src/motor/tramites';
import { DetectorBaches } from './src/motor/baches';
import { DetectorChoque } from './src/motor/choque';
import { compararHoy, Rutina, rutinaAhora, textoHora, textoHoy, ViajeHecho } from './src/motor/rutinas';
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
import { AvisoPermiso, bienvenidaVista, marcarBienvenida, PantallaBienvenida } from './src/ui/bienvenida';
import { cancelarParquimetro, cargarParquimetro, programarAvisosAuto, programarParquimetro } from './src/datos/avisos';
import { cargarMedidos, detalleSemana, guardarMedido, resumenSemana, textoSemana, type ViajeMedido } from './src/datos/estadisticas';
import { borrarRecientes } from './src/datos/lugaresGuardados';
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
import { mejorSalida } from './src/nav/salida';
import { actualizarAuto, autoDisponible } from './modules/mapcity-auto';
import { Evento, ParadaLibre, Plan, Semaforo } from './src/motor/tipos';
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
import { cercaDeLinea } from './src/nav/geometria';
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
import { CDMX, QUIETO_FIN, SEG_ATENTO, V_AUTO, V_BLOQUEO, V_RUMBO_GPS, VOLVER_A_SEGUIR, camaraManejo, camaraVista, metrosRedondos, mitad, suavizarAngulo, type LimiteActual, type Viaje } from './src/principal/constantes';
import { useDatosCiudad } from './src/principal/useDatosCiudad';
import { useCapasVisibles } from './src/principal/capasVisibles';
import { CapasMapa } from './src/principal/CapasMapa';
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
  const { clima, ubicacionAprox, contingencia, versionPrecios, agenda, capaMov } = useDatosCiudad(permiso);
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
  // Parada en el camino (gasolinera): la ruta pasa por ahí; al recalcular se respeta hasta llegar a ella
  const [parada, setParada] = useState<string | null>(null);
  const paradaRef = useRef<Gasolinera | null>(null);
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
    cargarAjustes().then((a) => {
      setAjustes(a);
      setAjustesListos(true);
    });
    cargarEstacionado().then(setEstacionado);
    cargarViajes().then(setViajesHechos);
    cargarMedidos().then(setMedidos);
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
    actualizarRutinas(viajesHechos, ajustes.frecuentes).then((rs) => setRutinasHechas(ajustes.frecuentes ? rs : []));
  }, [viajesHechos, ajustes.frecuentes, ajustesListos]);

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

  // ---------- Avisos de la noche anterior (Hoy No Circula / contingencia) y de verificación ----------
  useEffect(() => {
    if (!ajustesListos) return;
    programarAvisosAuto({ digito: ajustes.placa, holograma: ajustes.holograma }, contingencia, ajustes.avisoNoche).catch(
      () => undefined,
    );
  }, [ajustesListos, ajustes.placa, ajustes.holograma, ajustes.avisoNoche, contingencia]);

  // ---------- Sincronización con el servidor (cada minuto) ----------
  const sincronizar = () => {
    subirPendientes();
    if (ajustesRef.current.baches) subirGolpes();
    const tareas = [actualizarRemotos(idsInteres.current)];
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
  // Para el mapa: el sentido con mejor confianza de cada semáforo
  const mejorPlan = useMemo(() => {
    const m = new Map<string, Plan>();
    for (const [k, p] of planes) {
      const id = k.split(':')[0];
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
    const hnc = estadoHoyNoCircula(
      { digito: ajustesRef.current.placa, holograma: ajustesRef.current.holograma },
      new Date(),
      contingenciaRef.current,
    );
    const hoy = new Date().toDateString();
    if (hnc.restringidoAhora && hncAvisado.current !== hoy) {
      hncAvisado.current = hoy;
      setTimeout(
        () =>
          setAviso(
            hnc.porContingencia
              ? '🌫️ Contingencia ambiental: hoy no circulas (Doble Hoy No Circula)'
              : '🚫 Hoy no circulas (Hoy No Circula, 5:00 a 22:00)',
          ),
        6500,
      );
      hablar(
          hnc.porContingencia
            ? 'Atención: hay contingencia ambiental y según tu placa hoy no circulas'
            : 'Atención: según tu placa, hoy no circulas',
        );
    }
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
    if (posicion) return posicion;
    const ultima = await Location.getLastKnownPositionAsync();
    return (ultima ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }))).coords;
  };

  const infoDe = (ruta: Ruta): InfoRuta => {
    const sems = semaforosEnRuta(ruta.linea, osm.enRectangulo);
    const espera = sems.reduce((t, s) => t + esperaPromedio(planes.get(claveSentido(s.semaforo.id, s.sector))), 0);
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
    const llegadaT = salida + (ruta.duracion + espera) * 1000;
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
    paradaRef.current = null;
    setParada(null);
    setSeleccionado(null);
    setGasElegida(null);
    setDestino(lugar);
    destinoRef.current = lugar;
    setOpciones([]);
    setErrorRuta(false);
    setCargandoRuta(true);
    try {
      const origen = await ubicacionActual();
      const rutas = await calcularRutas(origen, lugar);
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
      mapa.current?.fitToCoordinates([origen, lugar, ...rutas[0].linea.puntos.filter((_, i) => i % 10 === 0)], {
        edgePadding: { top: 140, right: 50, bottom: 360, left: 50 },
        animated: true,
      });
    } catch {
      setErrorRuta(true);
    } finally {
      setCargandoRuta(false);
    }
  };

  const activarRuta = (ruta: Ruta) => {
    navegador.current = new Navegador(ruta);
    setSemRuta(semaforosEnRuta(ruta.linea, osm.enRectangulo));
    anunciosRuta.current.clear();
  };

  const iniciarNavegacion = async () => {
    const info = opciones[elegida];
    if (!info) return;
    activarRuta(info.ruta);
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
      viajeMedido.current = { t: salida.getTime(), est: info.ruta.duracion + info.espera };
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
            Date.now() + (progreso.tiempoRestante + esperaRestante) * 1000,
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
  const buscarParada = async () => {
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
      const rutas = await Promise.all(candidatas.map((g) => calcularRutaPor(origen, g, dest).catch(() => null)));
      const botones = candidatas.flatMap((g, i) => {
        const r = rutas[i];
        if (!r) return [];
        const extra = Math.max(0, Math.round((r.duracion - base.ruta.duracion) / 60));
        const texto = `${tituloGasolinera(g)} · $${g[c].toFixed(2)} · +${extra} min`;
        return [
          {
            text: texto,
            onPress: () => {
              paradaRef.current = g;
              setParada(`Parada: ${texto}`);
              setOpciones([infoDe(r)]);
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
  const quitarParada = () => {
    if (destinoRef.current) elegirDestino(destinoRef.current);
  };

  const cancelarDestino = () => {
    paradaRef.current = null;
    setParada(null);
    setDestino(null);
    destinoRef.current = null;
    setOpciones([]);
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
      paradaRef.current = null;
      setParada(null);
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
      const par = paradaRef.current;
      const ruta = par ? await calcularRutaPor(p, par, dest, rumbo) : (await calcularRutas(p, dest, rumbo))[0];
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
            const espera = semRutaRef.current
              .filter((s) => s.a > pr.a)
              .reduce((t, s) => t + esperaPromedio(planesRef.current.get(claveSentido(s.semaforo.id, s.sector))), 0);
            actualizarCompartido(comp, p, Date.now() + (pr.tiempoRestante + espera) * 1000, pr.restante);
          }
          anunciarManiobra(pr, v);
          // Parada hecha: estás junto a ella, o ya pasaste el punto de la ruta donde quedaba
          if (paradaRef.current) {
            const esc = nav.ruta.pasos.find((s) => s.tipo === 'parada');
            if (distancia(p, paradaRef.current) < 80 || (!!esc && !pr.fueraDeRuta && pr.a > esc.a + 30))
              paradaRef.current = null;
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
    ? semRuta.filter((s) => s.a > progreso.a).reduce((t, s) => t + esperaPromedio(planDe(s)), 0)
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
    manejando && idProximo && distProximo != null && distProximo < 400 ? fallas.get(idProximo) : undefined;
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
  const diaHoy = new Date(ahora).toDateString();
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
        const h = compararHoy(rutinaActual, i.ruta.duracion + i.espera, {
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
  const semana = useMemo(() => resumenSemana(medidos), [medidos, diaHoy]);
  const notas = useMemo((): Nota[] => {
    const n: Nota[] = recordatorios({ digito: ajustes.placa, holograma: ajustes.holograma }, new Date()).map((r) => ({
      icono: 'calendario',
      texto: r.texto,
      urgente: r.urgente,
    }));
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
    const rutina = rutinaActual;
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
  }, [diaHoy, horaNotas, ajustes.placa, ajustes.holograma, agenda, estacionado, rutinaActual, hoyRutina, ubicacionAprox, parquimetro, semana, manejando]);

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
    mejorPlan,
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
    if (cambio.frecuentes === false) {
      borrarViajes();
      setViajesHechos([]);
    }
  };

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
    const cam = await mapa.current?.getCamera();
    if (!cam) return;
    setGuardandoSemaforo(true);
    const r = await agregarSemaforo(cam.center);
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
      mapa.current?.animateCamera(camaraVista(p), { duration: 600 });
    } catch {
      // sin ubicación
    }
  };

  const bloqueado = manejando && velocidad > V_BLOQUEO;
  // Manejando o viendo rutas: mapa sin negocios ni edificios, para que resalten calles y ruta
  const enfoque = manejando || navegando || opciones.length > 0;
  const tema = noche ? NOCHE : OSCURO;

  if (!fuentes && !errorFuentes) return null;

  return (
    <TemaContexto.Provider value={tema}>
      <View style={styles.container}>
        <Mapa
          ref={mapa}
          initialRegion={CDMX}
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
          onPress={() => {
            setSeleccionado(null);
            setGasElegida(null);
          }}
          onLongPress={(c) =>
            !navegando &&
            !bloqueado &&
            elegirDestino({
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
            lineaNavegando={navegando ? lineaNavegando : null}
            onAcercar={(r) => mapa.current?.animateToRegion(r)}
          />
        </Mapa>

        {navegando && progreso ? (
          <BannerManiobra progreso={progreso} />
        ) : (
          !bloqueado &&
          !destino && <Buscador cerca={posicion} onElegir={elegirDestino} onAjustes={() => setVerAjustes(true)} />
        )}

        {manejando && !siguiendo && opciones.length === 0 && (
          <Pressable
            style={[styles.recentrar, { backgroundColor: tema.fondo }, elevacion(tema, 8)]}
            onPress={recentrar}
            accessibilityLabel="Recentrar el mapa en tu coche"
          >
            <Icono nombre="ubicar" tam={18} color={tema.acento} />
            <Text style={[styles.recentrarTexto, { color: tema.texto }]}>Recentrar</Text>
          </Pressable>
        )}

        {!manejando && !destino && permiso && (
          <Pressable
            style={[styles.botonUbicar, { backgroundColor: tema.fondo }, elevacion(tema, 6)]}
            onPress={centrarEnMi}
            accessibilityLabel="Centrar en mi ubicación"
          >
            <Icono nombre="ubicar" tam={20} color={tema.acento} />
          </Pressable>
        )}

        {!manejando && !destino && !agregando && (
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

        {agregando ? (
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
            parada={parada}
            onParada={buscarParada}
            onQuitarParada={quitarParada}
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
        ) : seleccionado ? (
          <PanelSemaforo
            semaforo={seleccionado}
            planes={planes}
            ahora={ahora}
            falla={fallas.get(seleccionado.id)}
            onCerrar={() => setSeleccionado(null)}
          />
        ) : (
          <PanelInicio
            hnc={hnc}
            clima={clima}
            contingencia={contingencia}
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
            propias: eventos.length + paradas.length,
            deOtros: servidorConfigurado ? todos.length - eventos.length : null,
          }}
          semana={semana ? detalleSemana(semana) : null}
          cerca={ubicacionAprox}
          onBorrarRecientes={() => {
            borrarRecientes();
            setAviso('Se borraron tus búsquedas recientes');
          }}
          onCambiar={cambiarAjuste}
          onCerrar={() => setVerAjustes(false)}
        />
        <AvisoChoque
          desde={choque}
          posicion={ultimaPos.current?.p ?? posicion}
          contacto={ajustes.contacto}
          onBien={() => setChoque(null)}
        />
        {permisoNegado && !verBienvenida && !manejando && <AvisoPermiso onCerrar={() => setPermisoNegado(false)} />}
        <PantallaBienvenida visible={verBienvenida} onContinuar={terminarBienvenida} />
        <StatusBar style={noche ? 'light' : 'dark'} />
      </View>
    </TemaContexto.Provider>
  );
}
