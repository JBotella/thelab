'use strict';

// Versión de escritorio de THE LAB: sirve el juego en local y lo abre en su propia ventana
// (Chrome o Edge en modo aplicación). Sin dependencias. Se ejecuta de tres formas:
//   - dentro de TheLab.exe (Node SEA), con los archivos del juego empaquetados en el propio .exe
//   - con el Node.js incluido en las versiones de Mac y Linux, con los archivos en ./web
//   - desde el propio proyecto con TheLab.vbs, con los archivos de ../dist

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const sea = require('node:sea');

const APP_ID = 'the-lab';
const HOST = '127.0.0.1';
const FIRST_PORT = Number(process.env.PORT) || 4680;
const LAST_PORT = FIRST_PORT + 20;
/** Margen para distinguir una recarga de página de un cierre de ventana. */
const CLOSE_GRACE_MS = 4000;
/** Si nadie se conecta en este tiempo, el navegador no ha llegado a abrirse. */
const STARTUP_TIMEOUT_MS = 90000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
};

// ---------- Archivos del juego ----------
// En el proyecto (TheLab.vbs) no hay ./web: se usa la compilación de dist/.
const WEB_ROOT = [path.join(__dirname, 'web'), path.join(__dirname, '../dist')].find((dir) =>
  fs.existsSync(dir),
);

function readGameFile(relative) {
  try {
    if (sea.isSea()) return Buffer.from(sea.getAsset(relative));
    const file = path.resolve(WEB_ROOT, relative);
    return file.startsWith(WEB_ROOT + path.sep) ? fs.readFileSync(file) : null;
  } catch {
    return null;
  }
}

// ---------- Vida del programa: termina al cerrarse la última ventana ----------
// Se usa una conexión abierta y no avisos periódicos: los navegadores frenan los
// temporizadores de las ventanas minimizadas y el programa se cerraría solo.
let browser = null;
const sessions = new Set();
let shutdownTimer = setTimeout(shutdown, STARTUP_TIMEOUT_MS);

function openSession(req, res) {
  clearTimeout(shutdownTimer);
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
  res.write(': conectado\n\n');
  sessions.add(res);
  req.on('close', () => {
    sessions.delete(res);
    if (sessions.size > 0) return;
    clearTimeout(shutdownTimer);
    shutdownTimer = setTimeout(shutdown, CLOSE_GRACE_MS);
  });
}

function shutdown() {
  // En Mac, cerrar la ventana no cierra el navegador.
  browser?.kill();
  process.exit(0);
}

// ---------- Servidor ----------
let port = FIRST_PORT;

function handle(req, res) {
  const send = (status, body, type = 'text/plain; charset=utf-8') => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(body);
  };
  // Impide que una web externa llegue al servidor apuntando su dominio a 127.0.0.1.
  if (req.headers.host !== `${HOST}:${port}`) return send(403, 'Prohibido');
  if (req.method !== 'GET') return send(405, 'Método no permitido');

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    return send(400, 'Dirección no válida');
  }
  if (pathname === '/api/info') return send(200, JSON.stringify({ app: APP_ID }), MIME['.json']);
  if (pathname === '/api/session') return openSession(req, res);

  const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
  const body = readGameFile(relative);
  if (!body) return send(404, 'No encontrado');
  send(200, body, MIME[path.extname(relative)] ?? 'application/octet-stream');
}

async function isAlreadyRunning() {
  try {
    const response = await fetch(`http://${HOST}:${port}/api/info`, {
      signal: AbortSignal.timeout(1500),
    });
    return (await response.json()).app === APP_ID;
  } catch {
    return false;
  }
}

const server = http.createServer(handle);
server.on('listening', () => {
  console.log(`THE LAB en http://${HOST}:${port}`);
  if (!process.argv.includes('--no-window')) browser = openWindow();
});
server.on('error', async (error) => {
  if (error.code !== 'EADDRINUSE') throw error;
  if (await isAlreadyRunning()) {
    // Ya hay un THE LAB abierto: basta con otra ventana.
    openWindow()?.unref();
    process.exit(0);
  }
  if (port >= LAST_PORT) throw error;
  server.listen(++port, HOST);
});
server.listen(port, HOST);

// ---------- Ventana ----------
function findBrowser() {
  const { env, platform } = process;
  const home = os.homedir();
  const candidates = {
    win32: () =>
      [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA]
        .filter(Boolean)
        .flatMap((base) => [
          path.join(base, 'Google/Chrome/Application/chrome.exe'),
          path.join(base, 'Microsoft/Edge/Application/msedge.exe'),
        ]),
    darwin: () =>
      ['Google Chrome', 'Microsoft Edge', 'Chromium', 'Brave Browser'].flatMap((name) =>
        ['/Applications', path.join(home, 'Applications')].map((dir) =>
          path.join(dir, `${name}.app/Contents/MacOS/${name}`),
        ),
      ),
    linux: () => [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/microsoft-edge',
      '/usr/bin/microsoft-edge-stable',
      '/usr/bin/brave-browser',
      '/snap/bin/chromium',
      '/var/lib/flatpak/exports/bin/com.google.Chrome',
      '/var/lib/flatpak/exports/bin/org.chromium.Chromium',
    ],
  }[platform];
  return candidates?.().find((file) => fs.existsSync(file));
}

/** Carpeta de datos del navegador: un perfil propio lo separa del que use el jugador. */
function profileDir() {
  const { env, platform } = process;
  const home = os.homedir();
  const base = {
    win32: env.LOCALAPPDATA,
    darwin: path.join(home, 'Library/Application Support'),
  }[platform];
  return path.join(base ?? env.XDG_DATA_HOME ?? path.join(home, '.local/share'), 'TheLab/browser');
}

function launch(command, args) {
  const child = spawn(command, args, { stdio: 'ignore', detached: true });
  child.on('error', (error) => console.error(`No se pudo abrir ${command}: ${error.message}`));
  return child;
}

function openWindow() {
  const url = `http://${HOST}:${port}/?desktop`;
  const executable = findBrowser();
  if (executable) {
    const args = [
      `--app=${url}`,
      `--user-data-dir=${profileDir()}`,
      '--window-size=1440,860',
      '--no-first-run',
      '--no-default-browser-check',
      '--ignore-gpu-blocklist',
    ];
    return launch(executable, args);
  }
  // Sin Chrome ni Edge: el navegador predeterminado.
  const [command, ...args] = {
    win32: ['cmd', '/c', 'start', '', url],
    darwin: ['open', url],
  }[process.platform] ?? ['xdg-open', url];
  launch(command, args);
  return null;
}
