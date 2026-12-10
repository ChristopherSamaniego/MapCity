import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { CapaPuntos, Circulos, HAY_TRAFICO, Linea, Lineas, Marcador, type Region } from '../mapa';
import { CocheEnMapa } from '../mapa/suave';
import { cruceDe, estadoActual } from '../motor/estimador';
import type { Objetivo } from '../motor/detector';
import type { CallePintada } from '../motor/calles';
import { puntosDeTramo, type TramoLento } from '../motor/flujo';
import type { PosibleFalla } from '../motor/fallas';
import type { Plan, Semaforo } from '../motor/tipos';
import { nombreDias } from '../datos/camino';
import { BARATO, COLOR_MARCA, type Gasolinera, type Llegada } from '../datos/servicios';
import { textoPeligro } from '../datos/peligro';
import { textoZonaRobo } from '../datos/robos';
import type { Verificentro } from '../datos/verificentros';
import { iconoMovilizacion, textoMovilizacion } from '../datos/movilizaciones';
import type { Estacionado } from '../datos/estacionado';
import { lugarEn, type LugarGuardado } from '../datos/lugaresGuardados';
import type { Ajustes } from '../datos/almacen';
import { restoDesde, type Linea as LineaRuta } from '../nav/geometria';
import type { Progreso } from '../nav/navegador';
import type { SemaforoEnRuta } from '../nav/semaforosEnRuta';
import type { Lugar } from '../nav/servicios';
import { iconoDeEmoji } from '../ui/iconos';
import { MarcadorLugar } from '../ui/lugares';
import { MarcadorIcono } from '../ui/marcadorIcono';
import type { InfoRuta } from '../ui/navegacion';
import { FASES, ROSA, SIN_DATOS } from '../ui/tema';
import { APRENDIENDO, CON_DATOS, MORADO, RUTA, RUTA_BORDE, RUTA_CLARA } from './constantes';
import type { CapasVisibles } from './capasVisibles';
import { styles } from './estilos';

const NADA: TramoLento[] = [];

interface Props {
  capas: CapasVisibles;
  enfoque: boolean;
  navegando: boolean;
  opciones: InfoRuta[];
  elegida: number;
  setElegida: (i: number) => void;
  noche: boolean;
  progreso: Progreso | null;
  lineaNavegando: LineaRuta | null;
  lentosNav: TramoLento[]; // tráfico medido en lo que falta de la ruta
  manejando: boolean;
  posicion: { latitude: number; longitude: number } | null;
  rumboCoche: number;
  ajustes: Ajustes;
  planDe: (s: SemaforoEnRuta) => Plan | undefined;
  ahora: number;
  mejorPlan: Map<string, Plan>; // por cruce (cruceDe)
  aprendiendo: Set<string>; // cruces con mediciones
  proximo: Objetivo | null;
  fallas: Map<string, PosibleFalla>;
  region: Region;
  onAcercar: (r: Region) => void;
  setSeleccionado: (s: Semaforo | null) => void;
  destino: Lugar | null;
  estacionado: Estacionado | null;
  gasElegida: Gasolinera | null;
  versionPrecios: number;
  setGasElegida: (g: Gasolinera) => void;
  llegada: Llegada | null;
  lugares: LugarGuardado[];
  paradas: Lugar[]; // paradas de la ruta
  onLugar?: (l: LugarGuardado) => void; // sin esto, al tocarlo solo dice su nombre
  verificentros: Verificentro[]; // los que se están viendo en el mapa
  verificentroElegido: Verificentro | null;
  onVerificentro: (v: Verificentro) => void;
  trafico: CallePintada[]; // calles con tráfico medido
}

/** Todo lo que se dibuja sobre el mapa: zonas, rutas, tianguis, tu coche, semáforos y marcadores. */
export function CapasMapa({
  capas,
  enfoque,
  navegando,
  opciones,
  elegida,
  setElegida,
  noche,
  progreso,
  lineaNavegando,
  lentosNav,
  manejando,
  posicion,
  rumboCoche,
  ajustes,
  planDe,
  ahora,
  mejorPlan,
  aprendiendo,
  proximo,
  fallas,
  region,
  onAcercar,
  setSeleccionado,
  destino,
  estacionado,
  gasElegida,
  versionPrecios,
  setGasElegida,
  llegada,
  lugares,
  paradas,
  onLugar,
  verificentros,
  verificentroElegido,
  onVerificentro,
  trafico,
}: Props) {
  const {
    lista,
    crucesVisibles,
    iconosCruce,
    camarasVisibles,
    tianguisVisibles,
    verCierres,
    topesVisibles,
    gasolinerasVisibles,
    encharcamientosVisibles,
    movilizacionesVisibles,
    bachesVisibles,
    robosVisibles,
    semaforosDeRuta,
    verEstacionamientos,
  } = capas;
  const combustible = ajustes.combustible;
  // Con el tráfico en vivo la ruta va translúcida: los colores del tráfico se tienen que ver debajo
  const conTrafico = HAY_TRAFICO && ajustes.trafico;
  const lineaTrafico = navegando ? lineaNavegando : (opciones[elegida]?.ruta.linea ?? null);
  const lentos = navegando ? lentosNav : (opciones[elegida]?.lentos ?? NADA);
  const desde = navegando ? Math.floor((progreso?.a ?? 0) / 20) * 20 : 0;
  const tramosLentos = useMemo(
    () =>
      lineaTrafico
        ? lentos
            .filter((x) => x.a1 > desde)
            .map((x) => ({
              puntos: puntosDeTramo(lineaTrafico, Math.max(x.a0, desde), x.a1),
              color: x.nivel === 'pesado' ? FASES.rojo : FASES.amarillo,
              ancho: navegando ? 9 : 7,
            }))
        : [],
    [lineaTrafico, lentos, desde, navegando],
  );
  return (
    <>
    {/* Zonas (debajo de los edificios): robos y encharcamientos */}
    {robosVisibles.length > 0 && (
      <Circulos
        id="robos"
        zonas={robosVisibles.map((z) => ({ latitude: z.latitude, longitude: z.longitude, radio: 160 }))}
        relleno="rgba(229,83,75,0.12)"
        borde="rgba(229,83,75,0.45)"
      />
    )}
    {encharcamientosVisibles.length > 0 && (
      <Circulos
        id="encharcamientos"
        zonas={encharcamientosVisibles.map((e) => ({ latitude: e.latitude, longitude: e.longitude, radio: e.radio }))}
        relleno="rgba(96,140,196,0.2)"
        borde="rgba(96,140,196,0.6)"
      />
    )}
    {/* Tráfico que midieron los teléfonos, en todas las calles (debajo de la ruta) */}
    {trafico.length > 0 && <Lineas id="calles" lineas={trafico} porZoom extremos="butt" />}
    {/* Cruce peligroso: se pintan las calles que entran al cruce (no un círculo) */}
    {verCierres && crucesVisibles.length > 0 && (
      <Lineas
        id="cruces"
        lineas={crucesVisibles.flatMap((c) =>
          c.brazos.map((b) => ({
            puntos: b,
            color: c.alto ? 'rgba(229,83,75,0.5)' : 'rgba(224,164,71,0.45)',
            ancho: enfoque ? 10 : 8,
          })),
        )}
      />
    )}

    {/* Opciones de ruta: las no elegidas en gris, la elegida en rosa encima. Van sobre los
        edificios: en 3D ningún edificio tapa la ruta. */}
    {!navegando &&
      opciones
        .map((o, i) => ({ o, i }))
        .sort((x, y) => (x.i === elegida ? 1 : 0) - (y.i === elegida ? 1 : 0))
        .map(({ o, i }) => (
          <Linea
            key={`op-${i}-${i === elegida}`}
            id={`op-${i}-${i === elegida ? 'e' : 'n'}`}
            puntos={o.ruta.linea.puntos}
            color={
              i === elegida ? (conTrafico ? RUTA_CLARA : RUTA) : conTrafico ? 'rgba(190,182,192,0.4)' : noche ? '#4a454d' : '#6e6873'
            }
            ancho={i === elegida ? 7 : conTrafico ? 4 : 5}
            borde={i === elegida && !conTrafico ? { color: RUTA_BORDE, ancho: 11 } : undefined}
            ranura="ruta"
            onPress={() => setElegida(i)}
          />
        ))}
    {navegando && progreso && lineaNavegando && (
      <Linea
        id="ruta-navegando"
        puntos={restoDesde(lineaNavegando, progreso.a)}
        color={conTrafico ? RUTA_CLARA : RUTA}
        ancho={9}
        borde={conTrafico ? undefined : { color: RUTA_BORDE, ancho: 14 }}
        ranura="ruta"
      />
    )}

    {/* Donde se midió tráfico, la ruta se pinta de ámbar (lento) o rojo (muy lento) */}
    {tramosLentos.length > 0 && !conTrafico && <Lineas id="trafico" ranura="encima" extremos="butt" lineas={tramosLentos} />}

    {/* Calle que ocupa cada tianguis puesto: franja ancha + cinta roja/blanca (como barricada).
        Va encima de la ruta para que se note si tu camino pasa por ahí. Si la calle se dedujo solo por
        cercanía (dudoso), una línea punteada delgada: es una sospecha, no un cierre. */}
    {tianguisVisibles.some((t) => t.calle) && (
      <>
        <Lineas
          id="tianguis-franja"
          lineas={tianguisVisibles.flatMap((t) =>
            t.calle && !t.calle.dudoso
              ? [
                  {
                    puntos: t.calle.puntos,
                    color: t.calle.exacto ? 'rgba(229,83,75,0.2)' : 'rgba(224,150,95,0.18)',
                    ancho: enfoque ? 16 : 13,
                  },
                ]
              : [],
          )}
        />
        <Lineas
          id="tianguis-cinta"
          ranura="encima"
          extremos="butt"
          lineas={tianguisVisibles.flatMap((t) =>
            t.calle && !t.calle.dudoso
              ? [{ puntos: t.calle.puntos, color: t.calle.exacto ? '#e5534b' : '#e0965f', ancho: 4 }]
              : [],
          )}
        />
        <Lineas
          id="tianguis-cinta-blanca"
          ranura="encima"
          extremos="butt"
          punteada={[1.5, 1.5]}
          lineas={tianguisVisibles.flatMap((t) =>
            t.calle && !t.calle.dudoso ? [{ puntos: t.calle.puntos, color: '#ffffff', ancho: 4 }] : [],
          )}
        />
        <Lineas
          id="tianguis-dudosos"
          ranura="encima"
          punteada={[1, 2]}
          lineas={tianguisVisibles.flatMap((t) =>
            t.calle && t.calle.dudoso ? [{ puntos: t.calle.puntos, color: 'rgba(224,150,95,0.85)', ancho: 3 }] : [],
          )}
        />
      </>
    )}

    {/* Tu coche: en 3D al manejar con la vista 3D; si no, visto desde arriba */}
    {manejando && posicion && (
      <CocheEnMapa
        posicion={posicion}
        rumbo={rumboCoche}
        tresD={ajustes.vista3d}
        diseno={ajustes.cocheDiseno}
        color={ajustes.cocheColor}
      />
    )}

    {/* Semáforos: en una capa del mapa (caben cientos sin trabar el teléfono) */}
    {semaforosDeRuta.length > 0 && (
      <CapaPuntos
        id="semaforos-ruta"
        puntos={semaforosDeRuta.map((s) => {
          const plan = planDe(s);
          const fase = plan && ahora < plan.validoHasta ? estadoActual(plan, ahora).fase : null;
          return {
            id: s.semaforo.id,
            latitude: s.semaforo.latitude,
            longitude: s.semaforo.longitude,
            color: fase ? FASES[fase] : aprendiendo.has(cruceDe(s.semaforo.id)) ? APRENDIENDO : SIN_DATOS,
            radio: 8,
            bordeAncho: 3,
          };
        })}
      />
    )}
    {lista.length > 0 && (
      <CapaPuntos
        id="semaforos"
        puntos={lista.map((m) => {
          if (m.tipo === 'grupo')
            return {
              id: `g:${m.clave}`,
              latitude: m.latitude,
              longitude: m.longitude,
              color: m.conDatos > 0 ? 'rgba(212,85,140,0.9)' : 'rgba(110,104,115,0.88)',
              radio: 13,
              bordeAncho: 1.5,
              borde: 'rgba(255,255,255,0.9)',
              texto: String(m.total),
            };
          const s = m.semaforo;
          const cruce = cruceDe(s.id);
          const plan = mejorPlan.get(cruce);
          const fase = plan && ahora < plan.validoHasta ? estadoActual(plan, ahora).fase : null;
          const esProximo = proximo?.semaforo.id === s.id;
          return {
            id: s.id,
            latitude: s.latitude,
            longitude: s.longitude,
            color: fase ? FASES[fase] : plan ? CON_DATOS : aprendiendo.has(cruce) ? APRENDIENDO : SIN_DATOS,
            radio: esProximo ? 11 : s.tipo === 'peatonal' ? 5 : 6.5,
            borde: fallas.has(cruce)
              ? FASES.amarillo
              : s.tipo === 'detectado'
                ? MORADO
                : esProximo
                  ? '#111111'
                  : '#ffffff',
            bordeAncho: fallas.has(cruce) || s.tipo === 'detectado' ? 3 : 2,
          };
        })}
        onPress={(id) => {
          if (id.startsWith('g:')) {
            const g = lista.find((m) => m.tipo === 'grupo' && `g:${m.clave}` === id);
            if (g && g.tipo === 'grupo')
              onAcercar({
                latitude: g.latitude,
                longitude: g.longitude,
                latitudeDelta: region.latitudeDelta / 3,
                longitudeDelta: region.longitudeDelta / 3,
              });
            return;
          }
          const uno = lista.find((m) => m.tipo === 'uno' && m.semaforo.id === id);
          if (uno && uno.tipo === 'uno' && !manejando) setSeleccionado(uno.semaforo);
        }}
      />
    )}

    {/* Marcadores (vistas): destino, topes, auto estacionado, avisos del camino, gasolina... */}
    {/* Si vas a uno de tus lugares, su figura hace de pin */}
    {destino && !lugarEn(lugares, destino) && (
      <Marcador coordinate={destino} title={destino.nombre} description={destino.detalle} anchor="bottom">
        <View style={styles.pinDestino}>
          <View style={styles.pinCabeza}>
            <View style={styles.pinPunto} />
          </View>
          <View style={styles.pinPata} />
        </View>
      </Marcador>
    )}
    {paradas.map((p, i) => (
      <Marcador key={`par-${i}-${p.latitude},${p.longitude}`} coordinate={p} title={p.nombre} description="Parada" anchor="bottom">
        <View style={styles.pinDestino}>
          <View style={styles.pinCabeza}>
            <Text style={styles.pinNumero}>{i + 1}</Text>
          </View>
          <View style={styles.pinPata} />
        </View>
      </Marcador>
    ))}
    {lugares.map((l) => (
      <MarcadorLugar
        key={`${l.id}-${l.icono}-${l.color}-${l.latitude},${l.longitude}`}
        lugar={l}
        onPress={onLugar && (() => onLugar(l))}
      />
    ))}
    {topesVisibles.map((t) => (
      <Marcador key={t.id} coordinate={t} title="Tope">
        <View style={styles.tope} />
      </Marcador>
    ))}
    {estacionado && !manejando && (
      <MarcadorIcono
        key={`auto-${estacionado.t}`}
        coordinate={estacionado}
        title="Tu auto"
        description={`Desde las ${new Date(estacionado.t).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}${estacionado.parquimetro ? ' · zona de parquímetros' : ''}`}
        icono="coche"
        color={ROSA}
      />
    )}
    {robosVisibles.length > 0 &&
      region.latitudeDelta <= 0.03 &&
      robosVisibles.map((z) => (
        <MarcadorIcono
          key={`m-${z.id}`}
          coordinate={z}
          title="Zona con robos a automovilistas"
          description={textoZonaRobo(z)}
          icono="robo"
          color={FASES.rojo}
        />
      ))}
    {bachesVisibles.map((b) => (
      <MarcadorIcono
        key={b.id}
        coordinate={b}
        title="Bache"
        description={`Lo sintieron conductores en ${b.dias} días distintos`}
        icono="bache"
        color={FASES.amarillo}
      />
    ))}
    {movilizacionesVisibles.map((m) => (
      <MarcadorIcono
        key={`${m.id}-${verCierres ? 1 : 0}`}
        coordinate={m}
        title={textoMovilizacion(m)}
        description={`${m.lugar}${m.destino ? ` → ${m.destino}` : ''}${m.aprox ? ' (ubicación aproximada)' : ''} · Agenda SSC`}
        icono={iconoDeEmoji(iconoMovilizacion(m)) ?? 'marcha'}
        color={MORADO}
        etiqueta={verCierres && m.hora ? m.hora : undefined}
        colorEtiqueta="#d9cdef"
      />
    ))}
    {/* Donde empieza y termina el cierre (los cruces por los que ya no puedes entrar) */}
    {verCierres &&
      tianguisVisibles.flatMap((t) =>
        t.calle && !t.calle.dudoso
          ? [t.calle.puntos[0], t.calle.puntos[t.calle.puntos.length - 1]].map((p, i) => (
              <Marcador
                key={`tx-${t.id}-${i}`}
                coordinate={p}
                title="Posible cierre por tianguis"
                description={`${t.ubicacion} · hasta las ${t.fin}:00`}
              >
                <View style={[styles.cierre, !t.calle!.exacto && styles.cierreAprox]}>
                  <View style={styles.cierreBarra} />
                </View>
              </Marcador>
            ))
          : [],
      )}
    {tianguisVisibles.map((t) => (
      <MarcadorIcono
        key={`${t.id}-${verCierres ? 1 : 0}`}
        coordinate={t.calle ? t.calle.puntos[Math.floor(t.calle.puntos.length / 2)] : t}
        title={
          !t.calle
            ? 'Tianguis puesto hoy'
            : t.calle.dudoso
              ? 'Tianguis puesto: no se sabe bien en qué calle'
              : 'Tianguis puesto: calle posiblemente cerrada'
        }
        description={`${t.ubicacion} · ${nombreDias(t.dias)} de ${t.inicio}:00 a ${t.fin}:00`}
        icono="tianguis"
        color={FASES.rojo}
        etiqueta={verCierres ? `${t.inicio}–${t.fin} h` : undefined}
        colorEtiqueta="#f09a94"
      />
    ))}
    {gasolinerasVisibles.map((g) => (
      <Marcador
        key={`${g.id}-${combustible}-${gasElegida?.id === g.id}-${versionPrecios}`}
        coordinate={g}
        onPress={() => {
          setSeleccionado(null);
          setGasElegida(g);
        }}
      >
        <View
          style={[
            styles.gas,
            g[combustible] <= BARATO[combustible] && styles.gasBarata,
            gasElegida?.id === g.id && styles.gasElegida,
          ]}
        >
          <View style={[styles.gasMarca, { backgroundColor: COLOR_MARCA[g.marca] ?? '#9aa1ab' }]} />
          <Text style={[styles.gasTexto, g[combustible] <= BARATO[combustible] && { color: '#fff' }]}>
            ${g[combustible].toFixed(2)}
          </Text>
        </View>
      </Marcador>
    ))}
    {verEstacionamientos &&
      llegada!.estacionamientos.map(({ lugar, distancia: d }) => (
        <Marcador
          key={lugar.id}
          coordinate={lugar}
          title={lugar.nombre}
          description={`${lugar.calle ? `${lugar.calle} · ` : ''}a ${Math.round(d / 10) * 10} m de tu destino`}
        >
          <View style={styles.estacionamiento}>
            <Text style={styles.estacionamientoTexto}>P</Text>
          </View>
        </Marcador>
      ))}
    {verificentros.map((v) => (
      <MarcadorIcono
        key={`${v.id}-${verificentroElegido?.id === v.id}`}
        coordinate={v}
        onPress={() => onVerificentro(v)}
        icono="verificado"
        color={verificentroElegido?.id === v.id ? ROSA : v.edomex ? '#7fb2e6' : '#8fd3ae'}
        etiqueta={verificentroElegido?.id === v.id ? v.nombre : undefined}
      />
    ))}
    {camarasVisibles.map((c) => (
      <MarcadorIcono
        key={c.id}
        coordinate={c}
        title="Cámara de fotocívicas"
        description={c.nombre}
        icono="camara"
        color={FASES.amarillo}
      />
    ))}
    {iconosCruce.map((c) => (
      <Marcador key={c.id} coordinate={c} title={c.nombre} description={textoPeligro(c)}>
        <View style={[styles.peligro, c.alto && styles.peligroAlto]}>
          <Text style={styles.peligroTexto}>!</Text>
        </View>
      </Marcador>
    ))}
    </>
  );
}
