// Prueba rápida de los datos de gasolineras y de la unión con los precios del día.
// Ejecutar: npx tsx scripts/probar-gasolina.ts
import {
  aplicarPrecios,
  BARATO,
  gasolinaBarata,
  GASOLINERAS,
  lugarPrecio,
  MEDIANA,
  PreciosDelDia,
  preciosActualizados,
} from '../src/datos/servicios';

let fallas = 0;
const ok = (cond: unknown, texto: string) => {
  console.log(`${cond ? '✔' : '✘'} ${texto}`);
  if (!cond) fallas++;
};

const zocalo = { latitude: 19.4326, longitude: -99.1332 };
const total = GASOLINERAS.items.length;
ok(total > 1000, `${total} gasolineras en la copia de la app`);
ok(GASOLINERAS.items.filter((g) => g.marca).length > 600, 'más de 600 con marca');
ok(MEDIANA.regular > 15 && MEDIANA.regular < 35, `mediana regular $${MEDIANA.regular}`);
ok(BARATO.regular <= MEDIANA.regular, `barato regular ≤ mediana ($${BARATO.regular})`);
for (const c of ['regular', 'premium', 'diesel'] as const) {
  const b = gasolinaBarata(zocalo, c, 3000);
  ok(b && b.estacion[c] > 0, `${c} más barata cerca del Zócalo: ${b?.estacion.nombre} $${b?.estacion[c]}`);
  if (b) {
    const l = lugarPrecio(b.estacion, c);
    ok(l.lugar >= 1 && l.lugar <= l.de, `es la ${l.lugar}ª de ${l.de} a 3 km de la estación`);
  }
}

// Precios del día: uno cambia, uno nuevo, fecha más reciente
const g = GASOLINERAS.items.find((x) => x.permiso && x.regular > 0)!;
const antes = preciosActualizados();
const prueba: PreciosDelDia = {
  actualizado: new Date(Date.parse(antes) + 3600000).toISOString(),
  estaciones: [
    [g.permiso, g.latitude, g.longitude, g.nombre, 1.11, g.premium, g.diesel],
    ['PL/PRUEBA/EXP/ES/2026', 19.43, -99.13, 'NUEVA SA DE CV', 2.22, 0, 0],
  ],
};
ok(aplicarPrecios(prueba), 'aplica precios más recientes');
ok(g.regular === 1.11, 'actualiza la gasolinera por permiso');
ok(GASOLINERAS.items.length === total + 1, 'agrega la gasolinera nueva');
ok(
  gasolinaBarata({ latitude: 19.43, longitude: -99.13 }, 'regular', 300)?.estacion.nombre === 'NUEVA SA DE CV',
  'la nueva aparece en las búsquedas',
);
ok(!aplicarPrecios(prueba), 'no vuelve a aplicar los mismos precios');
ok(preciosActualizados() === prueba.actualizado, 'cambia la fecha de los precios');

console.log(fallas ? `\n${fallas} fallas` : '\nTodo bien');
process.exit(fallas ? 1 : 0);
