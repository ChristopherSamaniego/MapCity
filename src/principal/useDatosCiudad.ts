import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { type Clima, consultarClima } from '../datos/clima';
import { consultarContingencia, type Contingencia } from '../datos/contingencia';
import { actualizarPreciosGas, cargarPreciosGuardados } from '../datos/preciosGas';
import { actualizarMovilizaciones, type Agenda, capaAgenda, cargarAgendaGuardada } from '../datos/movilizaciones';
import { CDMX } from './constantes';

/** Datos de la ciudad que se piden solos cada cierto tiempo: clima, contingencia, precios de
 *  gasolina y la agenda de marchas. No dependen de lo que hagas en la app. */
export function useDatosCiudad(permiso: boolean) {
  const [clima, setClima] = useState<Clima | null>(null);
  const [ubicacionAprox, setUbicacionAprox] = useState<{ latitude: number; longitude: number } | null>(null);
  const [contingencia, setContingencia] = useState<Contingencia | null>(null);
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

  // ---------- Contingencia ambiental (boletines de la CAMe, cada 15 min y al volver a la app) ----------
  useEffect(() => {
    const pedir = () =>
      consultarContingencia().then((c) => {
        if (c) setContingencia(c);
      });
    pedir();
    const id = setInterval(pedir, 15 * 60 * 1000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && pedir());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, []);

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

  return { clima, ubicacionAprox, contingencia, versionPrecios, agenda, capaMov };
}
