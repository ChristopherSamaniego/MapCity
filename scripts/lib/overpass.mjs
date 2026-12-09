// Consulta a Overpass (OpenStreetMap) probando varios espejos públicos.
export const ZMVM = '19.05,-99.45,19.95,-98.75'; // sur, oeste, norte, este
const SERVIDORES = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

export async function overpass(consulta) {
  for (const url of SERVIDORES) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'MapCity/0.1' },
        body: 'data=' + encodeURIComponent(consulta),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const datos = JSON.parse(await r.text()); // algunos espejos responden XML con error
      if (!Array.isArray(datos.elements)) throw new Error('respuesta sin elementos');
      return datos;
    } catch (e) {
      console.log(`  Overpass ${new URL(url).host} falló: ${e.message.slice(0, 70)}`);
    }
  }
  throw new Error('Ningún servidor de Overpass respondió; intenta más tarde');
}
