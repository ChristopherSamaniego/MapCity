// Estilo del mapa de Google en Expo Go para Android (en iPhone Apple Maps no acepta estilos: se usa
// su modo oscuro). Grafito cálido como los paneles; de noche un tono más oscuro.

import type { MapStyleElement } from 'react-native-maps';

interface Paleta {
  suelo: string;
  edificios: string;
  parque: string;
  agua: string;
  calle: string;
  calleBorde: string;
  avenida: string;
  via: string;
  viaBorde: string;
  texto: string;
  textoVia: string;
}

const DIA: Paleta = {
  suelo: '#2e2d30',
  edificios: '#3a383d',
  parque: '#2f3b33',
  agua: '#2a3341',
  calle: '#454148',
  calleBorde: '#2a292c',
  avenida: '#544f57',
  via: '#5e5259',
  viaBorde: '#3b3338',
  texto: '#a89fa8',
  textoVia: '#d9d2d9',
};

const NOCTURNA: Paleta = {
  suelo: '#161517',
  edificios: '#201e22',
  parque: '#18231c',
  agua: '#141a22',
  calle: '#2c292f',
  calleBorde: '#141315',
  avenida: '#37333a',
  via: '#43383f',
  viaBorde: '#231d21',
  texto: '#857e87',
  textoVia: '#b9b0b9',
};

function estilo(p: Paleta, enfoque: boolean): MapStyleElement[] {
  return [
    { elementType: 'geometry', stylers: [{ color: p.suelo }] },
    { elementType: 'labels.text.fill', stylers: [{ color: p.texto }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: p.suelo }, { weight: 3 }] },
    { featureType: 'administrative', elementType: 'geometry', stylers: [{ visibility: 'off' }] },
    { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: p.edificios }] },
    enfoque
      ? { featureType: 'poi', stylers: [{ visibility: 'off' }] }
      : { featureType: 'poi', elementType: 'labels.icon', stylers: [{ saturation: -70 }, { lightness: -15 }] },
    { featureType: 'poi', elementType: 'geometry', stylers: [{ color: p.edificios }] },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: p.parque }] },
    { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: p.calle }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: p.calleBorde }] },
    { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
    { featureType: 'road.arterial', elementType: 'geometry.fill', stylers: [{ color: p.avenida }] },
    { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: p.via }] },
    { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: p.viaBorde }] },
    { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: p.textoVia }] },
    { featureType: 'road.arterial', elementType: 'labels.text.fill', stylers: [{ color: p.textoVia }] },
    enfoque
      ? { featureType: 'transit', stylers: [{ visibility: 'off' }] }
      : { featureType: 'transit', elementType: 'labels.icon', stylers: [{ saturation: -70 }, { lightness: -15 }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: p.agua }] },
    { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: p.texto }] },
  ];
}

const ESTILOS = {
  dia: estilo(DIA, false),
  diaEnfoque: estilo(DIA, true),
  noche: estilo(NOCTURNA, false),
  nocheEnfoque: estilo(NOCTURNA, true),
};

export function estiloGoogle(noche: boolean, enfoque: boolean): MapStyleElement[] {
  if (noche) return enfoque ? ESTILOS.nocheEnfoque : ESTILOS.noche;
  return enfoque ? ESTILOS.diaEnfoque : ESTILOS.dia;
}
