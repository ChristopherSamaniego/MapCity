// Genera el reporte para SEMOVI / SSC: cruces semaforizados que conviene revisar.
// Ejecutar: npm run reporte  → reportes/reporte-semovi-AAAA-MM-DD.md y dos CSV.
//
// Parte A (datos públicos, disponible desde hoy): cruces SEMAFORIZADOS con más hechos de tránsito.
// Parte B (mediciones de MapCity): cruces donde más se espera, por sentido y hora pico.
//   Viene de la función ranking_cruces del servidor (solo datos agregados, anónimos).
// Parte C (mediciones de MapCity): semáforos con posible falla en los últimos 7 días (apagados o en
//   intermitente: nadie se detuvo durante media hora donde normalmente sí). Función posibles_fallas.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Indice, dist } from './lib/geo.mjs';

const leer = (f) => JSON.parse(readFileSync(new URL(`../src/datos/${f}`, import.meta.url), 'utf8'));
const hoy = new Date().toISOString().slice(0, 10);
const SECTOR = { N: 'hacia el norte', E: 'hacia el oriente', S: 'hacia el sur', O: 'hacia el poniente' };
const mapa = (p) => `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=18/${p.lat}/${p.lon}`;
const csv = (filas) =>
  filas.map((f) => f.map((x) => (/[",\n]/.test(String(x)) ? `"${String(x).replace(/"/g, '""')}"` : x)).join(',')).join('\n');

// ---------- Semáforos conocidos (todas las fuentes) ----------
const semaforos = new Map();
const indSem = new Indice();
for (const [id, lat, lon] of leer('semaforos-zmvm.json').semaforos) semaforos.set(`osm-${id}`, { lat, lon });
for (const [id, lat, lon] of leer('semaforos-mapillary.json').semaforos) semaforos.set(`mly-${id}`, { lat, lon });
for (const [id, lat, lon] of leer('semaforos-ssc.json').semaforos) semaforos.set(`ssc-${id}`, { lat, lon });
for (const p of semaforos.values()) indSem.agregar(p);

// ---------- Parte A: seguridad ----------
const peligro = leer('cruces-peligrosos.json');
const semaforizados = peligro.cruces
  .map(([lat, lon, choques, atropellos, muertos, heridos, nombre]) => ({ lat, lon, choques, atropellos, muertos, heridos, nombre }))
  // El mapa usa un umbral más bajo; el reporte se queda con los de ≥12 hechos (o 2+ muertes)
  .filter((c) => c.choques >= 12 || c.muertos >= 2)
  .filter((c) => indSem.cerca(c, 40).length > 0);

const prioridad = (c) => (c.muertos >= 2 ? 'Alta' : c.muertos === 1 || c.atropellos >= 15 ? 'Media' : 'Normal');
function recomendacion(c) {
  // Una acción principal según el patrón dominante de los hechos
  const partePeatonal = c.atropellos / Math.max(1, c.choques);
  if (partePeatonal >= 0.2) return 'Revisar fase y tiempo de cruce peatonal (muchos atropellos)';
  if (c.choques >= 60) return 'Revisar entreverde (amarillo + todo rojo) y vueltas protegidas (muchos choques)';
  if (c.muertos > 0) return 'Revisar velocidad de llegada al cruce (hubo muertes)';
  return 'Revisar programación y visibilidad del semáforo';
}

// ---------- Parte B: tiempos medidos por MapCity ----------
let medidos = [];
let notaB = '';
let fallas = [];
let notaC = '';
const URL_SB = process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY;
async function rpc(nombre, args) {
  const r = await fetch(`${URL_SB}/rest/v1/rpc/${nombre}`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
if (URL_SB && KEY) {
  try {
    medidos = (await rpc('ranking_cruces', { dias: 28 }))
      .map((m) => ({ ...m, ...semaforos.get(m.semaforo_id) }))
      .filter((m) => m.lat != null);
  } catch (e) {
    notaB = `No se pudo consultar el servidor (${e.message}).`;
  }
  try {
    // Una fila por semáforo y sentido: cuántas medias horas con falla y cuándo fue la última
    const porSemaforo = new Map();
    for (const f of await rpc('posibles_fallas', { horas: 168 })) {
      const p = semaforos.get(f.semaforo_id);
      if (!p) continue;
      const k = `${f.semaforo_id}:${f.sector}`;
      const a = porSemaforo.get(k) ?? { ...f, ...p, ventanas: 0, pasesTotal: 0, ultima: f.inicio };
      a.ventanas++;
      a.pasesTotal += f.pases;
      if (f.inicio > a.ultima) a.ultima = f.inicio;
      porSemaforo.set(k, a);
    }
    fallas = [...porSemaforo.values()].sort((a, b) => b.ventanas - a.ventanas || (a.ultima < b.ultima ? 1 : -1));
  } catch (e) {
    notaC = `No se pudo consultar el servidor (${e.message}).`;
  }
} else notaB = notaC = 'Servidor no configurado (.env).';
if (!fallas.length && !notaC) notaC = 'Sin posibles fallas detectadas en los últimos 7 días.';
const horaMx = (iso) =>
  new Date(iso).toLocaleString('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'short', timeStyle: 'short' });
if (!medidos.length && !notaB)
  notaB = 'Todavía no hay suficientes mediciones (se requieren al menos 10 arranques por cruce y sentido en 28 días).';
for (const m of medidos) {
  const c = semaforizados.find((x) => dist(x, m) < 50);
  m.choques = c?.choques ?? 0;
}

// ---------- Archivos ----------
const carpeta = new URL('../reportes/', import.meta.url);
mkdirSync(carpeta, { recursive: true });
writeFileSync(
  new URL(`reporte-semovi-${hoy}-seguridad.csv`, carpeta),
  csv([
    ['cruce', 'latitud', 'longitud', 'choques', 'atropellos', 'muertes', 'lesionados', 'prioridad', 'recomendacion', 'mapa'],
    ...semaforizados.map((c) => [c.nombre, c.lat, c.lon, c.choques, c.atropellos, c.muertos, c.heridos, prioridad(c), recomendacion(c), mapa(c)]),
  ]),
);
writeFileSync(
  new URL(`reporte-semovi-${hoy}-tiempos.csv`, carpeta),
  csv([
    ['semaforo', 'sentido', 'latitud', 'longitud', 'arranques', 'pases', 'espera_mediana_s', 'espera_p85_s', 'hora_pico', 'choques_2021_2024', 'mapa'],
    ...medidos.map((m) => [m.semaforo_id, SECTOR[m.sector], m.lat, m.lon, m.arranques, m.pases, m.espera_mediana, m.espera_p85, m.hora_pico, m.choques, mapa(m)]),
  ]),
);
writeFileSync(
  new URL(`reporte-semovi-${hoy}-fallas.csv`, carpeta),
  csv([
    ['semaforo', 'sentido', 'latitud', 'longitud', 'medias_horas_con_falla', 'coches_sin_detenerse', 'ultima_vez', 'mapa'],
    ...fallas.map((f) => [f.semaforo_id, SECTOR[f.sector], f.lat, f.lon, f.ventanas, f.pasesTotal, horaMx(f.ultima), mapa(f)]),
  ]),
);

const top = semaforizados.slice(0, 30);
const md = `# Cruces semaforizados para revisión — Ciudad de México

**Fecha:** ${hoy} · **Elaborado por:** MapCity

## Resumen

- ${semaforizados.length.toLocaleString('es-MX')} cruces **con semáforo** registraron entre ${peligro.periodo.replace('–', ' y ')} al menos 12 hechos de tránsito cada uno (o 2 o más muertes).
- Los 30 primeros suman ${top.reduce((s, c) => s + c.choques, 0).toLocaleString('es-MX')} hechos, ${top.reduce((s, c) => s + c.atropellos, 0)} atropellos y ${top.reduce((s, c) => s + c.muertos, 0)} muertes.
- ${medidos.length ? `MapCity midió tiempos de espera en ${medidos.length} cruces y sentidos (últimos 28 días).` : 'La sección de tiempos de espera medidos se llenará conforme haya conductores usando MapCity.'}
- ${fallas.length ? `${fallas.length} semáforos (por sentido) se comportaron como apagados o en intermitente en los últimos 7 días.` : 'No se detectaron semáforos con posible falla en los últimos 7 días.'}

## A. Seguridad: cruces semaforizados con más hechos de tránsito (${peligro.periodo})

Ordenados por gravedad (un atropello pesa como 3 choques y una muerte como 10).

| # | Cruce | Choques | Atropellos | Muertes | Recomendación |
|---|---|---:|---:|---:|---|
${top.map((c, i) => `| ${i + 1} | [${c.nombre}](${mapa(c)}) | ${c.choques} | ${c.atropellos} | ${c.muertos} | ${recomendacion(c)} |`).join('\n')}

Lista completa: \`reporte-semovi-${hoy}-seguridad.csv\`.

## B. Tiempos de espera medidos por MapCity (últimos 28 días)

${
  medidos.length
    ? `| # | Semáforo | Sentido | Espera mediana | Espera p85 | Hora pico | Choques |
|---|---|---|---:|---:|---:|---:|
${medidos
  .slice(0, 30)
  .map((m, i) => `| ${i + 1} | [${m.semaforo_id}](${mapa(m)}) | ${SECTOR[m.sector]} | ${Math.round(m.espera_mediana)} s | ${Math.round(m.espera_p85)} s | ${m.hora_pico ?? '—'}:00 | ${m.choques} |`)
  .join('\n')}

Lista completa: \`reporte-semovi-${hoy}-tiempos.csv\`.`
    : notaB
}

## C. Semáforos con posible falla (últimos 7 días)

Medias horas en las que varios coches cruzaron sin detenerse, en ciclos distintos, y ninguno se detuvo, en
semáforos donde normalmente una parte de los coches sí se detiene. Puede ser un semáforo apagado, en
intermitente o con una fase atorada en verde.

${
  fallas.length
    ? `| # | Semáforo | Sentido | Medias horas con falla | Coches sin detenerse | Última vez |
|---|---|---|---:|---:|---|
${fallas
  .slice(0, 30)
  .map((f, i) => `| ${i + 1} | [${f.semaforo_id}](${mapa(f)}) | ${SECTOR[f.sector]} | ${f.ventanas} | ${f.pasesTotal} | ${horaMx(f.ultima)} |`)
  .join('\n')}

Lista completa: \`reporte-semovi-${hoy}-fallas.csv\`.`
    : notaC
}

## Metodología

- **Ubicación de semáforos:** OpenStreetMap, detecciones de Mapillary en fotos de calle y cruces registrados como semaforizados por la SSC. Un cruce de la parte A se considera semaforizado si hay un semáforo a menos de 40 m.
- **Hechos de tránsito:** base de hechos de tránsito registrados por la SSC (Datos Abiertos CDMX). Se agrupan por par de calles y alcaldía; la ubicación es la mediana de las coordenadas.
- **Tiempos de espera:** MapCity detecta de forma pasiva, con el GPS del teléfono, cuándo un auto se detiene frente a un semáforo y cuándo arranca. No se guardan recorridos ni datos personales: solo el semáforo, el sentido, la hora y la espera. El ranking exige al menos 10 arranques por cruce y sentido.
- **Posibles fallas:** si históricamente se detiene una fracción r de los coches, la probabilidad de que n coches en ciclos distintos pasen todos sin detenerse es (1 − r)^n; se reporta cuando es menor a 2%. Los coches que pasan en el mismo tramo de 2 minutos cuentan como uno (van en pelotón).
- **Limitaciones:** las coordenadas de los hechos pueden tener errores de captura; los tiempos medidos dependen de cuántos conductores usen la app en cada cruce.

## Fuentes

- Datos Abiertos CDMX: hechos de tránsito registrados por la SSC (2018–2024), fotocívicas, velocidad máxima en vías primarias (CC-BY-4.0).
- © Colaboradores de OpenStreetMap (ODbL) · © Mapillary (CC BY-SA 4.0).
`;
writeFileSync(new URL(`reporte-semovi-${hoy}.md`, carpeta), md);
console.log(
  `Reporte en reportes/reporte-semovi-${hoy}.md · ${semaforizados.length} cruces semaforizados peligrosos · ${medidos.length} con tiempos medidos · ${fallas.length} con posible falla.${notaB ? ` (${notaB})` : ''}`,
);
