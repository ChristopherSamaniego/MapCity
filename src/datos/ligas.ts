// Ligas a trámites oficiales (revisadas el 9 dic 2026). Se abren en el navegador o en Mapas.

import { Linking, Platform } from 'react-native';
import type { Punto } from '../motor/tipos';

export const LIGAS = {
  /** Secretaría de Administración y Finanzas: adeudos (infracciones, tenencia) por placa. */
  adeudos: 'https://data.finanzas.cdmx.gob.mx/consulta_adeudos',
  /** Portal de fotocívicas de la SEMOVI (pide entrar con Llave CDMX). */
  fotocivicas: 'https://tramites.cdmx.gob.mx/fotocivicas/public/',
  /** Citas y lista oficial de verificentros (SEDEMA). */
  citasVerificacion: 'https://citasverificentros.cdmx.gob.mx/',
};

export const abrir = (url: string) => Linking.openURL(url).catch(() => undefined);

/** Busca "verificentro" en la app de mapas del teléfono, alrededor de donde estás. */
export function verificentrosCerca(cerca: Punto | null) {
  const q = encodeURIComponent('Verificentro');
  if (Platform.OS === 'ios')
    return abrir(`https://maps.apple.com/?q=${q}${cerca ? `&sll=${cerca.latitude},${cerca.longitude}` : ''}`);
  return abrir(cerca ? `geo:${cerca.latitude},${cerca.longitude}?q=${q}` : `geo:0,0?q=${q}`);
}
