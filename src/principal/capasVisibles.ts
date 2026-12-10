import { useMemo } from 'react';
import { HAY_TRAFICO, MAPA_PROPIO, type Region } from '../mapa';
import { cruceDe } from '../motor/estimador';
import { camarasEnRectangulo } from '../datos/camaras';
import { crucesEnRectangulo } from '../datos/peligro';
import { ENCHARCAMIENTOS, encharcamientosEnRuta, TIANGUIS, tianguisActivo, tianguisEnRuta, TOPES } from '../datos/camino';
import { GASOLINERAS, type Llegada } from '../datos/servicios';
import type { Clima } from '../datos/clima';
import { capaBaches } from '../datos/baches';
import { ZONAS_ROBO, zonasRoboEnRuta } from '../datos/robos';
import { type Agenda, capaAgenda, ventana } from '../datos/movilizaciones';
import type { Ajustes } from '../datos/almacen';
import * as osm from '../datos/osm';
import { cercaDeLinea, type Linea as LineaRuta } from '../nav/geometria';
import type { Progreso } from '../nav/navegador';
import { type SemaforoEnRuta, semaforosEnRuta } from '../nav/semaforosEnRuta';
import type { Lugar } from '../nav/servicios';
import { LIMITES_CAPA, LIMITES_VISTAS, marcadores } from '../ui/marcadores';
import type { InfoRuta } from '../ui/navegacion';
import { enRegion, mitad, sinEncimar, tianguisSinRepetir } from './constantes';

export interface EntradaCapas {
  navegando: boolean;
  lineaNavegando: LineaRuta | null;
  opciones: InfoRuta[];
  elegida: number;
  clima: Clima | null;
  ajustes: Ajustes;
  destino: Lugar | null;
  manejando: boolean;
  region: Region;
  detectados: unknown;
  aprendiendo: Set<string>;
  ahora: number;
  versionPrecios: number;
  agenda: Agenda | null;
  capaMov: ReturnType<typeof capaAgenda>;
  versionRemota: number;
  semRuta: SemaforoEnRuta[];
  progreso: Progreso | null;
  llegada: Llegada | null;
}

/** Qué se dibuja depende de lo que estás haciendo: en el inicio, capas según el zoom; con una
 *  ruta (eligiendo o navegando), solo lo que está sobre esa ruta. Menos ruido = se entiende mejor. */
export function useCapasVisibles(e: EntradaCapas) {
  const {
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
  } = e;
  const combustible = ajustes.combustible;
  const mapaPropio = MAPA_PROPIO && !(HAY_TRAFICO && ajustes.trafico); // aguanta muchos más puntos
  // Qué se dibuja depende de lo que estás haciendo: en el inicio, capas según el zoom; con una
  // ruta (eligiendo o navegando), solo lo que está sobre esa ruta. Menos ruido = se entiende mejor.
  const lineaActiva = navegando ? lineaNavegando : (opciones[elegida]?.ruta.linea ?? null);
  const capasRuta = useMemo(() => {
    if (!lineaActiva || lineaActiva.puntos.length < 2) return null;
    const lats = lineaActiva.puntos.map((p) => p.latitude);
    const lons = lineaActiva.puntos.map((p) => p.longitude);
    const m = 0.001;
    const caja = [Math.min(...lats) - m, Math.min(...lons) - m, Math.max(...lats) + m, Math.max(...lons) + m] as const;
    const sobre = <T extends { latitude: number; longitude: number }>(xs: T[], sep: number) =>
      xs.filter((x) => cercaDeLinea(lineaActiva, x, sep) != null);
    return {
      semaforos: semaforosEnRuta(lineaActiva, osm.enRectangulo),
      camaras: sobre(camarasEnRectangulo(...caja), 40),
      cruces: sobre(crucesEnRectangulo(...caja), 25),
      tianguis: tianguisEnRuta(lineaActiva),
      encharcamientos: clima?.lloviendo ? encharcamientosEnRuta(lineaActiva) : [],
      robos: ajustes.robos ? zonasRoboEnRuta(lineaActiva) : [],
    };
  }, [lineaActiva, clima?.lloviendo, ajustes.robos]);
  const enInicio = !destino && !manejando;

  // eslint-disable-next-line react-hooks/exhaustive-deps -- versión/hora: fuerzan a recalcular cuando cambian los datos
  const enPantalla = useMemo(() => osm.enRectangulo(...mitad(region)), [region, detectados]);
  const lista = useMemo(
    () =>
      destino
        ? []
        : marcadores(enPantalla, region, (id) => aprendiendo.has(cruceDe(id)), mapaPropio ? LIMITES_CAPA : LIMITES_VISTAS),
    [enPantalla, region, aprendiendo, destino, mapaPropio],
  );
  const crucesVisibles = useMemo(() => {
    if (capasRuta) return capasRuta.cruces;
    if (region.latitudeDelta > 0.06) return [];
    const todos = [...crucesEnRectangulo(...mitad(region))].sort((a, b) => Number(b.alto) - Number(a.alto));
    return region.latitudeDelta <= 0.02 ? todos : todos.filter((c) => c.alto);
  }, [region, capasRuta]);
  // Las calles de todos los cruces se pintan; el ⚠️ solo una vez si hay dos datos casi en el mismo punto
  const iconosCruce = useMemo(() => sinEncimar(crucesVisibles, 25), [crucesVisibles]);
  const camarasVisibles = useMemo(
    () => capasRuta?.camaras ?? (region.latitudeDelta <= 0.05 ? camarasEnRectangulo(...mitad(region)) : []),
    [region, capasRuta],
  );
  const horaCapas = Math.floor(ahora / 600000); // cada 10 min
  const tianguisVisibles = useMemo(
    () =>
      tianguisSinRepetir(
        capasRuta?.tianguis ??
          ((enInicio || manejando) && region.latitudeDelta <= 0.03
            ? TIANGUIS.enRectangulo(...mitad(region))
                .filter((t) => tianguisActivo(t))
                .slice(0, 60)
            : []),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- versión/hora: fuerzan a recalcular cuando cambian los datos
    [region, horaCapas, capasRuta, enInicio, manejando],
  );
  const verCierres = region.latitudeDelta <= 0.02;
  // Topes: solo al manejar y con el mapa cerca (son miles)
  const topesVisibles = useMemo(
    () => (manejando && region.latitudeDelta <= 0.015 ? TOPES.enRectangulo(...mitad(region)).slice(0, 80) : []),
    [region, manejando],
  );
  const gasolinerasVisibles = useMemo(
    () =>
      enInicio && region.latitudeDelta <= 0.025
        ? GASOLINERAS.enRectangulo(...mitad(region))
            .filter((g) => g[combustible] > 0)
            .slice(0, 40)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- versión/hora: fuerzan a recalcular cuando cambian los datos
    [region, enInicio, combustible, versionPrecios],
  );
  const encharcamientosVisibles = useMemo(
    () =>
      capasRuta?.encharcamientos ??
      (clima?.lloviendo && region.latitudeDelta <= 0.15 ? ENCHARCAMIENTOS.enRectangulo(...mitad(region)) : []),
    [region, clima?.lloviendo, capasRuta],
  );
  // Marchas y eventos que aún no terminan; en una ruta, solo los cercanos a ella
  const movilizacionesVisibles = useMemo(() => {
    if (!agenda) return [];
    const t = horaCapas * 600000; // inicio del bloque de 10 min (se recalcula cada 10 min)
    const vigentes = (m: (typeof agenda.eventos)[number]) => ventana(m, agenda.fecha)[1] >= t;
    if (lineaActiva && lineaActiva.puntos.length > 1)
      return capaMov.sobreLinea(lineaActiva, (m) => (m.aprox ? 500 : 300), vigentes);
    return region.latitudeDelta <= 0.2 ? capaMov.enRectangulo(...mitad(region)).filter(vigentes) : [];
  }, [agenda, capaMov, region, lineaActiva, horaCapas]);
  const bachesVisibles = useMemo(
    () =>
      ajustes.baches && region.latitudeDelta <= 0.02 ? capaBaches().enRectangulo(...mitad(region)).slice(0, 80) : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- versión/hora: fuerzan a recalcular cuando cambian los datos
    [region, ajustes.baches, versionRemota],
  );
  const robosVisibles = useMemo(
    () =>
      !ajustes.robos
        ? []
        : (capasRuta?.robos ?? (region.latitudeDelta <= 0.08 ? ZONAS_ROBO.enRectangulo(...mitad(region)) : [])),
    [region, ajustes.robos, capasRuta],
  );
  const semaforosDeRuta: SemaforoEnRuta[] = (
    navegando ? semRuta.filter((s) => !progreso || s.a > progreso.a - 20) : (capasRuta?.semaforos ?? [])
  ).filter((s) => mapaPropio || enRegion(region, s.semaforo)); // en el mapa del sistema, solo los que se ven
  const verEstacionamientos = !!llegada && (!navegando || (progreso?.restante ?? Infinity) < 1500);
  return {
    enPantalla,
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
  };
}

export type CapasVisibles = ReturnType<typeof useCapasVisibles>;
