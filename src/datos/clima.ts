// Clima actual con Open-Meteo (gratis, sin llave, CC BY 4.0): si está lloviendo se avisan los
// sitios de encharcamiento, y de día/noche depende el estilo del mapa.

import { Punto } from '../motor/tipos';

export interface Clima {
  lloviendo: boolean;
  precipitacion: number; // mm en la última hora
  probabilidadProxima: number; // % de lluvia en la próxima hora
  esDeDia: boolean;
  temperatura: number | null; // °C
  codigo: number; // código WMO del tiempo actual
  hora: number; // ms epoch de la consulta
}

/** Ícono del tiempo actual según el código WMO. */
export function iconoClima(c: Clima): string {
  const k = c.codigo;
  if (k >= 95) return '⛈️';
  if (LLUVIA(k)) return '🌧️';
  if (k === 45 || k === 48) return '🌫️';
  if (k >= 2) return c.esDeDia ? '⛅' : '☁️';
  return c.esDeDia ? '☀️' : '🌙';
}

// Códigos WMO de llovizna, lluvia, chubascos y tormenta
const LLUVIA = (c: number) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;

export async function consultarClima(p: Punto): Promise<Clima> {
  const url =
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${p.latitude.toFixed(3)}&longitude=${p.longitude.toFixed(3)}` +
    '&current=temperature_2m,precipitation,weather_code,is_day&hourly=precipitation_probability&forecast_hours=2&timezone=auto';
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Open-Meteo: ${r.status}`);
  const j = (await r.json()) as {
    current: {
      temperature_2m?: number;
      precipitation: number;
      weather_code: number;
      is_day: number;
    };
    hourly?: { precipitation_probability?: (number | null)[] };
  };
  return {
    lloviendo: j.current.precipitation >= 0.1 || LLUVIA(j.current.weather_code),
    precipitacion: j.current.precipitation,
    probabilidadProxima: j.hourly?.precipitation_probability?.[1] ?? 0,
    esDeDia: j.current.is_day === 1,
    temperatura: j.current.temperature_2m ?? null,
    codigo: j.current.weather_code,
    hora: Date.now(),
  };
}

/** Sin datos de clima: de noche entre 19:00 y 7:00. */
export const esDeNochePorHora = (fecha = new Date()) => fecha.getHours() >= 19 || fecha.getHours() < 7;
