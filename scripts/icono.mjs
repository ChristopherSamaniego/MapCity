// Dibuja el ícono de la app (pin con un semáforo) y sus variantes en assets/.  npm run icono
// Usa Chrome o Edge para convertir el dibujo a PNG.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const NAVEGADOR = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find(existsSync);
if (!NAVEGADOR) throw new Error('Se necesita Chrome o Edge');

const PIN = 'M512 900C512 900 222 640 222 412A290 290 0 0 1 802 412C802 640 512 900 512 900Z';
const CAJA = 'x="412" y="200" width="200" height="424" rx="84"';
const LUCES = [290, 412, 534];
const pin = `
  <defs><linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ec74ab"/><stop offset="1" stop-color="#c43a78"/></linearGradient></defs>
  <path d="${PIN}" fill="url(#r)"/>
  <rect ${CAJA} fill="#29282b"/>
  <circle cx="512" cy="${LUCES[0]}" r="50" fill="#e5534b"/>
  <circle cx="512" cy="${LUCES[1]}" r="50" fill="#e8ab4a"/>
  <circle cx="512" cy="${LUCES[2]}" r="50" fill="#57c98f"/>`;
const silueta = `<mask id="m"><rect width="1024" height="1024" fill="#fff"/><rect ${CAJA} fill="#000"/>${LUCES.map((y) => `<circle cx="512" cy="${y}" r="50" fill="#fff"/>`).join('')}</mask>
  <path d="${PIN}" fill="#fff" mask="url(#m)"/>`;
const chico = (x, k) => `<g transform="translate(512 512) scale(${k}) translate(-512 -511)">${x}</g>`;
const FONDO = `<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#45434a"/><stop offset="1" stop-color="#232225"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#f)"/>`;

const dir = mkdtempSync(join(tmpdir(), 'icono-'));
function png(nombre, dibujo, lado = 1024) {
  const html = join(dir, `${nombre}.html`);
  writeFileSync(
    html,
    `<style>*{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 1024 1024">${dibujo}</svg>`,
  );
  execFileSync(NAVEGADOR, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000',
    `--user-data-dir=${join(dir, 'perfil')}`, `--window-size=${lado},${lado}`, `--screenshot=${resolve('assets', nombre + '.png')}`,
    pathToFileURL(html).href,
  ], { stdio: 'ignore' });
}
png('icon', FONDO + chico(pin, 0.98));
// Android recorta las orillas: el dibujo va en el 60 % del centro
png('android-icon-foreground', chico(pin, 0.66));
png('android-icon-monochrome', chico(silueta, 0.66));
png('splash-icon', chico(pin, 0.9));
png('favicon', FONDO + chico(pin, 0.98), 48);
console.log('Listo: assets/*.png');
