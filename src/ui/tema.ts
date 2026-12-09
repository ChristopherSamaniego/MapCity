// Colores de la app: grafito cálido con acento rosa mexicano apagado (sin neones).
// De día el grafito es más claro; de noche (si está activado) baja un tono para no deslumbrar.

import { createContext, useContext, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Fase } from '../motor/tipos';

export interface Tema {
  oscuro: boolean;
  fondoApp: string; // fondo de pantallas completas (ajustes)
  fondo: string; // paneles
  fondoSuave: string; // tarjetas dentro de un panel, chips
  borde: string;
  texto: string;
  textoSec: string;
  textoTer: string;
  acento: string;
  acentoSuave: string;
  textoAcento: string; // texto sobre acentoSuave
  verde: string;
  verdeSuave: string;
  rojo: string;
  rojoSuave: string;
  ambar: string;
  ambarSuave: string;
  morado: string; // marchas y eventos
  banner: string; // aviso de maniobra
  sombra: number; // opacidad
}

/** Colores del semáforo, apagados para no deslumbrar. */
export const FASES: Record<Fase, string> = { verde: '#4cb782', amarillo: '#e0a447', rojo: '#e5534b' };
export const SIN_DATOS = '#857e87';
export const ROSA = '#d4558c';

/** Tipografía de números y títulos (la de los señalamientos de carretera). */
export const LETRA = {
  negra: 'Overpass_900Black',
  fuerte: 'Overpass_800ExtraBold',
  media: 'Overpass_700Bold',
};

/** Grafito de día (aclarado un 25 % respecto al de noche). */
export const OSCURO: Tema = {
  oscuro: true,
  fondoApp: '#282829',
  fondo: '#313033',
  fondoSuave: '#39383c',
  borde: '#49454b',
  texto: '#f7f2f5',
  textoSec: '#b3aab3',
  textoTer: '#8a838b',
  acento: ROSA,
  acentoSuave: '#503a47',
  textoAcento: '#eeb0ca',
  verde: '#4cb782',
  verdeSuave: '#354940',
  rojo: '#e5534b',
  rojoSuave: '#503838',
  ambar: '#e0a447',
  ambarSuave: '#504533',
  morado: '#a68fd8',
  banner: '#96325e',
  sombra: 0.35,
};

/** Grafito de noche: el mismo diseño, un tono más oscuro. */
export const NOCHE: Tema = {
  ...OSCURO,
  fondoApp: '#0e0d0f',
  fondo: '#18171a',
  fondoSuave: '#211f24',
  borde: '#322e35',
  textoSec: '#a89fa8',
  textoTer: '#7a737b',
  acentoSuave: '#3a2230',
  textoAcento: '#e89bbd',
  verdeSuave: '#1c3328',
  rojoSuave: '#3a1f1f',
  ambarSuave: '#3a2e1a',
  banner: '#7e2a4f',
  sombra: 0.5,
};

export const TemaContexto = createContext<Tema>(OSCURO);
export const useTema = () => useContext(TemaContexto);

type Estilos = Parameters<typeof StyleSheet.create>[0];

/** Estilos que dependen del tema, calculados una vez por tema. */
export function useEstilos<T extends Estilos>(crear: (t: Tema) => T): Readonly<T> {
  const t = useTema();
  return useMemo(() => StyleSheet.create(crear(t)), [t, crear]);
}

/** Sombra/elevación de los paneles flotantes. */
export const elevacion = (t: Tema, nivel = 8) => ({
  elevation: nivel,
  shadowColor: '#000',
  shadowOpacity: t.sombra,
  shadowRadius: nivel + 4,
  shadowOffset: { width: 0, height: 2 },
});
