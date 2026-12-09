// Prueba del lector de la agenda de movilizaciones de la SSC con el texto real del 8 dic 2026.
// Ejecutar: npx tsx scripts/probar-agenda.ts
import paginas from './fixtures/agenda-ssc-2026-12-08.json';
import { leerPaginas, parecido } from '../supabase/functions/movilizaciones/agenda';

let fallas = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    fallas++;
    console.log('✗', msg);
  }
};

const { fecha, eventos } = leerPaginas(paginas as string[]);
for (const e of eventos)
  console.log(
    `${e.tipo.padEnd(13)} ${e.hora ?? 'día '} ${String(e.aforo ?? '').padStart(6)}  ${e.lugarCrudo.replace(/\s+/g, ' ').trim().slice(0, 70)}${e.destino ? ' → ' + e.destino.slice(0, 30) : ''}${e.fecha ? ' [' + e.fecha + ']' : ''}`,
  );

ok(fecha === '2026-12-08', `fecha ${fecha}`);
// 7 concentraciones (una con 2 lugares) + 5 citas + 4 rodadas + 8 de esparcimiento = 25 puntos
ok(eventos.length === 25, `${eventos.length} eventos (se esperaban 25)`);
ok(eventos.filter((e) => e.tipo === 'rodada').length === 4, 'rodadas');
const estadio = eventos.find((e) => /Estadio GNP/.test(e.lugarCrudo));
ok(estadio?.tipo === 'evento' && estadio.aforo === 70000 && estadio.hora === '21:00', 'Estadio GNP');
const feria = eventos.find((e) => /Alameda Central/.test(e.lugarCrudo));
ok(feria?.hora === null && /^Del 01 de diciembre de 2026 al 07 de enero de 2027$/.test(feria?.fecha ?? ''), `feria: ${feria?.fecha}`);
const diputados = eventos.find((e) => /Cámara de Diputados/.test(e.lugarCrudo));
ok(diputados?.tipo === 'concentracion' && diputados.aforo === 80 && !/Demanda/.test(diputados.lugarCrudo), 'Diputados');
ok(eventos.filter((e) => /Monumento a la Madre|División del Norte/.test(e.lugarCrudo)).length === 2, 'Lugar 1 y 2');
ok(parecido('Cámara de Diputados, Puerta 1', 'Cámara de Diputados'), 'parecido Diputados');
ok(!parecido('Edificio de Gobierno', 'Calle Gobierno'), 'no parecido calle');
ok(parecido('Zócalo Capitalino', 'Zócalo'), 'parecido Zócalo');
ok(parecido('Estadio GNP Seguros', 'Estadio GNP Seguros'), 'parecido estadio');

console.log(fallas ? `\n${fallas} fallas` : '\nTodo bien');
process.exitCode = fallas ? 1 : 0;
