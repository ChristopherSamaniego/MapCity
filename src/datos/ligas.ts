// Ligas a trámites oficiales (revisadas el 9 dic 2026). Se abren en el navegador.

import { Linking } from 'react-native';

export const LIGAS = {
  /** Secretaría de Administración y Finanzas: adeudos (infracciones, tenencia) por placa. */
  adeudos: 'https://data.finanzas.cdmx.gob.mx/consulta_adeudos',
  /** Portal de fotocívicas de la SEMOVI (pide entrar con Llave CDMX). */
  fotocivicas: 'https://tramites.cdmx.gob.mx/fotocivicas/public/',
  /** Citas y lista oficial de verificentros (SEDEMA). */
  citasVerificacion: 'https://citasverificentros.cdmx.gob.mx/',
  /** Reportar errores del mapa (lo pide el servidor de rutas de respaldo). */
  corregirMapa: 'https://www.openstreetmap.org/fixthemap',
};

export const abrir = (url: string) => Linking.openURL(url).catch(() => undefined);
