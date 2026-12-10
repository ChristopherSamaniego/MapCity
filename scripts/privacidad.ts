// Genera la página del aviso de privacidad (la piden App Store y Google Play).  npm run privacidad
// @ts-expect-error -- este proyecto no trae los tipos de Node
import { mkdirSync, writeFileSync } from 'node:fs';
import { AVISO, CONTACTO, FECHA_AVISO, RESPONSABLE } from '../src/datos/privacidad';

if (!RESPONSABLE || !CONTACTO) console.warn('OJO: falta poner RESPONSABLE y CONTACTO en src/datos/privacidad.ts antes de publicar.');
const seguro = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const html = `<!DOCTYPE html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Aviso de privacidad de MapCity</title>
<style>
  :root { color-scheme: light dark; --fondo: #fff; --texto: #262428; --suave: #625c64; --acento: #b83a72; }
  @media (prefers-color-scheme: dark) { :root { --fondo: #282829; --texto: #f2edf0; --suave: #b9b1b8; --acento: #ec74ab; } }
  body { margin: 0; background: var(--fondo); color: var(--texto); font: 17px/1.6 system-ui, sans-serif; }
  main { max-width: 42rem; margin: 0 auto; padding: 2.5rem 1.25rem 4rem; }
  h1 { line-height: 1.2; margin: 0 0 .25rem; }
  h2 { color: var(--acento); font-size: 1.15rem; margin: 2rem 0 .25rem; }
  p { margin: .5rem 0; }
  .fecha { color: var(--suave); }
</style>
</head>
<body><main>
<h1>Aviso de privacidad de MapCity</h1>
<p class="fecha">Vigente desde el ${FECHA_AVISO}</p>
${AVISO.map((s) => `<h2>${seguro(s.titulo)}</h2>\n${s.parrafos.map((p) => `<p>${seguro(p)}</p>`).join('\n')}`).join('\n')}
<h2>Responsable y contacto</h2>
<p>${seguro(RESPONSABLE || '(pendiente)')} · ${seguro(CONTACTO || '(pendiente)')}</p>
</main></body>
</html>
`;
mkdirSync('publico', { recursive: true });
writeFileSync('publico/privacidad.html', html);
console.log('Listo: publico/privacidad.html');
