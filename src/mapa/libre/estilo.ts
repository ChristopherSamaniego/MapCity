// Estilo del mapa (MapLibre + mosaicos vectoriales de OpenFreeMap, gratis y sin llave).
// Grafito cálido como los paneles: de día un poco más claro, de noche un tono más oscuro.
// Al manejar o ver una ruta se quitan negocios para que resalten la ruta rosa y las calles.
//
// El estilo trae "ranuras" vacías (capas invisibles) para que lo que agrega la app quede siempre en
// el mismo orden aunque se monte y desmonte: bajo los edificios (zonas, cruces), sobre los edificios
// (la ruta: así nunca la tapa un edificio en 3D), encima de todo (coche, calles cerradas) y puntos.

import type { StyleSpecification } from '@maplibre/maplibre-react-native';

export type Ranura = 'bajo' | 'ruta' | 'encima' | 'puntos';
/** Id de la capa ancla: lo que se pone en una ranura se inserta justo debajo de ella. */
export const RANURA: Record<Ranura, string> = {
  bajo: 'ranura-bajo',
  ruta: 'ranura-ruta',
  encima: 'ranura-encima',
  puntos: 'ranura-puntos',
};
export const CAPA_EDIFICIOS = ['edificios-3d', 'edificios'];

interface Paleta {
  suelo: string;
  edificio: string;
  edificioPlano: string;
  parque: string;
  agua: string;
  calle: string;
  calleBorde: string;
  avenida: string;
  via: string;
  viaBorde: string;
  texto: string;
  textoVia: string;
  halo: string;
}

const DIA: Paleta = {
  suelo: '#2e2d30',
  edificio: '#45424a',
  edificioPlano: '#3a383d',
  parque: '#2f3b33',
  agua: '#2a3341',
  calle: '#454148',
  calleBorde: '#29282b',
  avenida: '#56515a',
  via: '#655760',
  viaBorde: '#3b3338',
  texto: '#a89fa8',
  textoVia: '#e2dbe2',
  halo: '#2e2d30',
};

const NOCTURNA: Paleta = {
  suelo: '#161517',
  edificio: '#27252a',
  edificioPlano: '#201e22',
  parque: '#18231c',
  agua: '#141a22',
  calle: '#2c292f',
  calleBorde: '#121113',
  avenida: '#38343b',
  via: '#463a42',
  viaBorde: '#231d21',
  texto: '#857e87',
  textoVia: '#bdb4bd',
  halo: '#161517',
};

const FUENTE = ['Noto Sans Regular'];
const FUENTE_FUERTE = ['Noto Sans Bold'];
const NOMBRE = ['coalesce', ['get', 'name:es'], ['get', 'name']];
const ancla = (id: string) => ({ id, type: 'background' as const, layout: { visibility: 'none' as const } });
const clase = (...c: string[]) => ['match', ['get', 'class'], c, true, false];
/** Ancho de calle según el zoom (crece rápido al acercarse, como en los mapas de navegación). */
const ancho = (z12: number, z18: number) => [
  'interpolate',
  ['exponential', 1.6],
  ['zoom'],
  11,
  z12 * 0.5,
  12,
  z12,
  18,
  z18,
];

function construir(p: Paleta, enfoque: boolean, tresD: boolean): StyleSpecification {
  const calles = [
    { id: 'via', c: ['motorway', 'trunk'], a: [1.4, 30], color: p.via, borde: p.viaBorde },
    { id: 'avenida', c: ['primary', 'secondary'], a: [1.1, 24], color: p.avenida, borde: p.calleBorde },
    { id: 'calle-media', c: ['tertiary'], a: [0.8, 19], color: p.avenida, borde: p.calleBorde },
    { id: 'calle', c: ['minor', 'service'], a: [0.4, 13], color: p.calle, borde: p.calleBorde },
  ];
  return {
    version: 8,
    name: 'MapCity grafito',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      omt: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
        attribution:
          '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Datos de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    },
    layers: [
      { id: 'suelo', type: 'background', paint: { 'background-color': p.suelo } },
      {
        id: 'parques',
        type: 'fill',
        source: 'omt',
        'source-layer': 'park',
        paint: { 'fill-color': p.parque, 'fill-opacity': 0.9 },
      },
      {
        id: 'pasto',
        type: 'fill',
        source: 'omt',
        'source-layer': 'landcover',
        filter: clase('grass', 'wood'),
        paint: { 'fill-color': p.parque, 'fill-opacity': 0.6 },
      },
      { id: 'agua', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': p.agua } },
      // Bordes y luego rellenos, de la calle más chica a la más grande
      ...calles
        .slice()
        .reverse()
        .map((k) => ({
          id: `${k.id}-borde`,
          type: 'line' as const,
          source: 'omt',
          'source-layer': 'transportation',
          filter: ['all', clase(...k.c), ['!=', ['get', 'brunnel'], 'tunnel']],
          layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const },
          paint: { 'line-color': k.borde, 'line-width': ancho(k.a[0] + 1, k.a[1] + 3) },
        })),
      ...calles
        .slice()
        .reverse()
        .map((k) => ({
          id: k.id,
          type: 'line' as const,
          source: 'omt',
          'source-layer': 'transportation',
          filter: ['all', clase(...k.c), ['!=', ['get', 'brunnel'], 'tunnel']],
          layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const },
          paint: { 'line-color': k.color, 'line-width': ancho(k.a[0], k.a[1]) },
        })),
      ancla(RANURA.bajo),
      {
        id: 'edificios',
        type: 'fill',
        source: 'omt',
        'source-layer': 'building',
        minzoom: 13,
        ...(tresD ? { maxzoom: 15 } : {}),
        paint: { 'fill-color': p.edificioPlano, 'fill-outline-color': p.calleBorde },
      },
      ...(tresD
        ? [
            {
              id: 'edificios-3d',
              type: 'fill-extrusion' as const,
              source: 'omt',
              'source-layer': 'building',
              minzoom: 15,
              filter: ['!', ['has', 'hide_3d']],
              paint: {
                'fill-extrusion-color': p.edificio,
                'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.6, ['get', 'render_height']],
                'fill-extrusion-base': ['get', 'render_min_height'],
                'fill-extrusion-opacity': 0.88,
                'fill-extrusion-vertical-gradient': true,
              },
            },
          ]
        : []),
      ancla(RANURA.ruta),
      ancla(RANURA.encima),
      {
        id: 'nombres-agua',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'water_name',
        layout: { 'text-field': NOMBRE, 'text-font': FUENTE, 'text-size': 12 },
        paint: { 'text-color': '#7f93ad', 'text-halo-color': p.halo, 'text-halo-width': 1.2 },
      },
      {
        id: 'nombres-calles',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'transportation_name',
        minzoom: 13,
        filter: clase('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'),
        layout: {
          'symbol-placement': 'line',
          'text-field': NOMBRE,
          'text-font': ['step', ['zoom'], ['literal', FUENTE], 15, ['literal', FUENTE_FUERTE]],
          'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 17, 13.5],
          'text-rotation-alignment': 'map',
          'text-pitch-alignment': 'viewport',
          'symbol-spacing': 320,
        },
        paint: { 'text-color': p.textoVia, 'text-halo-color': p.halo, 'text-halo-width': 1.6 },
      },
      ...(!enfoque
        ? [
            {
              id: 'lugares',
              type: 'symbol' as const,
              source: 'omt',
              'source-layer': 'poi',
              minzoom: 16,
              filter: ['<=', ['get', 'rank'], 20],
              layout: { 'text-field': NOMBRE, 'text-font': FUENTE, 'text-size': 11, 'text-max-width': 8 },
              paint: { 'text-color': p.texto, 'text-halo-color': p.halo, 'text-halo-width': 1.2 },
            },
          ]
        : []),
      {
        id: 'colonias',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'place',
        minzoom: 11,
        maxzoom: 16,
        filter: clase('suburb', 'neighbourhood', 'quarter', 'town', 'village'),
        layout: {
          'text-field': NOMBRE,
          'text-font': FUENTE_FUERTE,
          'text-size': ['interpolate', ['linear'], ['zoom'], 11, 11, 15, 13],
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.08,
          'text-max-width': 8,
        },
        paint: { 'text-color': p.texto, 'text-halo-color': p.halo, 'text-halo-width': 1.4 },
      },
      {
        id: 'ciudades',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'place',
        maxzoom: 12,
        filter: clase('city'),
        layout: { 'text-field': NOMBRE, 'text-font': FUENTE_FUERTE, 'text-size': 15 },
        paint: { 'text-color': p.textoVia, 'text-halo-color': p.halo, 'text-halo-width': 1.6 },
      },
      ancla(RANURA.puntos),
    ],
  } as StyleSpecification;
}

const cache = new Map<string, StyleSpecification>();

/** Estilo según la hora (si el modo más oscuro de noche está activo), si vas manejando y la vista 3D. */
export function estiloMapa(noche: boolean, enfoque: boolean, tresD: boolean): StyleSpecification {
  const k = `${noche}-${enfoque}-${tresD}`;
  let e = cache.get(k);
  if (!e) cache.set(k, (e = construir(noche ? NOCTURNA : DIA, enfoque, tresD)));
  return e;
}
