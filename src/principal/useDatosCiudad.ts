import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { type Clima, consultarClima } from '../datos/clima';
import { cargarRevisada, revisarContingencia, type Revisada, VIGENCIA } from '../datos/circula';
import type { Contingencia } from '../datos/contingencia';
import { actualizarPreciosGas, cargarPreciosGuardados } from '../datos/preciosGas';
import { actualizarMovilizaciones, type Agenda, capaAgenda, cargarAgendaGuardada } from '../datos/movilizaciones';
import { CDMX } from './constantes';

export interface EstadoContingencia {
  datos: Contingencia | null;
  revisadaEn: number | null; // ms: la última vez que se confirmó
  fallo: boolean; // la última consulta no funcionó
  lista: boolean; // ya se leyó lo guardado en el teléfono
}

const CADA = 3 * 60000;
const REINTENTO = 15000;

/** Datos de la ciudad que se piden solos cada cierto tiempo: clima, contingencia, precios de
 *  gasolina y la agenda de marchas. No dependen de lo que hagas en la app. */
export function useDatosCiudad(permiso: boolean) {
  const [clima, setClima] = useState<Clima | null>(null);
  const [ubicacionAprox, setUbicacionAprox] = useState<{ latitude: number; longitude: number } | null>(null);
  const [contingencia, setContingencia] = useState<EstadoContingencia>({
    datos: null,
    revisadaEn: null,
    fallo: false,
    lista: false,
  });
  const [vuelta, setVuelta] = useState(0); // al cambiar, se consulta otra vez
  const revisarCirculaYa = () => {
    setContingencia((v) => ({ ...v, fallo: false }));
    setVuelta((v) => v + 1);
  };
  const [versionPrecios, setVersionPrecios] = useState(0);
  const [agenda, setAgenda] = useState<Agenda | null>(null);
  const capaMov = useMemo(() => capaAgenda(agenda), [agenda]);

  // ---------- Clima (Open-Meteo, cada 10 min): lluvia → encharcamientos; día/noche → estilo del mapa ----------
  useEffect(() => {
    if (!permiso) return;
    const pedir = async () => {
      try {
        const ultima = await Location.getLastKnownPositionAsync();
        const p = ultima?.coords ?? CDMX;
        if (ultima) setUbicacionAprox({ latitude: p.latitude, longitude: p.longitude });
        setClima(await consultarClima(p));
      } catch {
        // sin conexión: se usa la hora para el modo noche y no se avisan encharcamientos
      }
    };
    pedir();
    const id = setInterval(pedir, 10 * 60 * 1000);
    return () => clearInterval(id);
  }, [permiso]);

  // ---------- Contingencia ambiental (boletines de la CAMe, cada 3 min y al volver a la app) ----------
  useEffect(() => {
    let vivo = true;
    let id: ReturnType<typeof setTimeout> | undefined;
    const poner = (r: Revisada | null, fallo: boolean) =>
      vivo &&
      setContingencia((v) => ({
        // Si no cambió se deja el mismo objeto: así no se reprograman los avisos cada 3 min
        datos: r && JSON.stringify(r.datos) !== JSON.stringify(v.datos) ? r.datos : v.datos,
        revisadaEn: r?.t ?? v.revisadaEn,
        fallo,
        lista: true,
      }));
    const pedir = async () => {
      clearTimeout(id);
      const r = await revisarContingencia();
      const vigente = !!r && Date.now() - r.t < VIGENCIA;
      poner(r, !vigente);
      if (!vivo) return;
      clearTimeout(id);
      id = setTimeout(pedir, vigente ? CADA : REINTENTO);
    };
    cargarRevisada().then((r) => {
      if (!vuelta) poner(r, false);
      pedir();
    });
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      setContingencia((v) => ({ ...v, fallo: false }));
      pedir();
    });
    return () => {
      vivo = false;
      clearTimeout(id);
      sub.remove();
    };
  }, [vuelta]);

  // ---------- Precios de gasolina del día (CRE vía Supabase; copia en el teléfono) ----------
  useEffect(() => {
    const avisar = (cambio: boolean) => cambio && setVersionPrecios((v) => v + 1);
    cargarPreciosGuardados()
      .then(avisar)
      .then(() => actualizarPreciosGas().then(avisar));
    const sub = AppState.addEventListener('change', (s) => s === 'active' && actualizarPreciosGas().then(avisar));
    return () => sub.remove();
  }, []);

  // ---------- Marchas, rodadas y eventos del día (agenda SSC, cada 30 min y al volver a la app) ----------
  useEffect(() => {
    cargarAgendaGuardada().then((a) => a && setAgenda(a));
    const pedir = (forzar = false) => actualizarMovilizaciones(forzar).then((a) => a && setAgenda(a));
    pedir(true);
    const id = setInterval(() => pedir(), 30 * 60 * 1000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && pedir());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, []);

  return { clima, ubicacionAprox, contingencia, revisarCirculaYa, versionPrecios, agenda, capaMov };
}
