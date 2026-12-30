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
  '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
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

// ---------- Laboratorios y construcciones guardados ----------
// Fuera de la carpeta del programa: así sobreviven a las actualizaciones y los comparten el .exe
// y TheLab.vbs.
const DATA = path.resolve(process.env.THELAB_DATA ?? path.join(os.homedir(), 'TheLab'));
/** Carpeta de cada colección que pide el juego. */
const FOLDERS = {
  labs: path.join(DATA, 'laboratorios'),
  blueprints: path.join(DATA, 'construcciones'),
};
const BACKUPS = path.join(DATA, 'copias');
const TRASH = path.join(DATA, 'papelera');
const CAPTURES = path.join(DATA, 'capturas');
const EXTENSION = '.thelab.json';
const DAILY_COPIES = 7;
const MAX_BYTES = 64 * 1024 * 1024;

const labFile = (folder, id) => path.join(folder, id + EXTENSION);

function listLabs(folder) {
  if (!fs.existsSync(folder)) return [];
  return fs
    .readdirSync(folder)
    .filter((name) => name.endsWith(EXTENSION))
    .flatMap((name) => {
      try {
        const { savedAt, world } = JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
        const id = name.slice(0, -EXTENSION.length);
        return [{ id, name: world.name, savedAt, pieces: Object.keys(world.entities).length }];
      } catch (error) {
        console.warn(`No se puede leer ${name}: ${error.message}`);
        return [];
      }
    })
    .sort((a, b) => b.savedAt - a.savedAt);
}

function writeLab(folder, id, content) {
  const { app, world } = JSON.parse(content);
  if (app !== APP_ID || world.id !== id) throw new Error('El contenido no es ese laboratorio');
  for (const dir of [folder, BACKUPS]) fs.mkdirSync(dir, { recursive: true });

  // Cada día, el estado anterior al primer guardado queda como copia.
  const file = labFile(folder, id);
  const backup = path.join(BACKUPS, `${id}_${new Date().toISOString().slice(0, 10)}${EXTENSION}`);
  if (fs.existsSync(file) && !fs.existsSync(backup)) {
    fs.copyFileSync(file, backup);
    const copies = fs.readdirSync(BACKUPS).filter((name) => name.startsWith(`${id}_`));
    for (const old of copies.sort().slice(0, -DAILY_COPIES)) fs.rmSync(path.join(BACKUPS, old));
  }
  // Escribir aparte y renombrar: un corte a medias no deja el archivo roto.
  fs.writeFileSync(`${file}.tmp`, content);
  fs.renameSync(`${file}.tmp`, file);
}

function trashLab(folder, id) {
  fs.mkdirSync(TRASH, { recursive: true });
  const file = labFile(folder, id);
  if (fs.existsSync(file)) {
    fs.renameSync(file, path.join(TRASH, `${id}_${Date.now()}${EXTENSION}`));
  }
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error('El archivo es demasiado grande');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function handleLabs(req, send, folder, id) {
  if (!id) return send(200, JSON.stringify(listLabs(folder)), MIME['.json']);
  if (req.method === 'PUT') writeLab(folder, id, (await readBody(req)).toString('utf8'));
  else if (req.method === 'DELETE') trashLab(folder, id);
  else if (fs.existsSync(labFile(folder, id)))
    return send(200, fs.readFileSync(labFile(folder, id)), MIME['.json']);
  else return send(404, 'No existe ese archivo');
  send(200, '');
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

/** Guarda una foto y contesta con su ruta, para enseñársela al jugador. */
async function saveCapture(req, send, name) {
  const image = await readBody(req);
  if (!image.subarray(0, 4).equals(PNG_SIGNATURE)) return send(400, 'No es una imagen PNG');
  fs.mkdirSync(CAPTURES, { recursive: true });
  const file = path.join(CAPTURES, `${name}.png`);
  fs.writeFileSync(file, image);
  send(200, file);
}

// ---------- Registro de errores ----------
const ERRORS = path.join(DATA, 'errores.log');
/** Al pasar de aquí se empieza otro, y se conserva el anterior. */
const MAX_LOG_BYTES = 1024 * 1024;
const MAX_ENTRY = 8000;

function logError(text) {
  try {
    fs.mkdirSync(DATA, { recursive: true });
    if (fs.existsSync(ERRORS) && fs.statSync(ERRORS).size > MAX_LOG_BYTES)
      fs.renameSync(ERRORS, path.join(DATA, 'errores.anterior.log'));
    fs.appendFileSync(ERRORS, `[${new Date().toISOString()}] ${text.slice(0, MAX_ENTRY)}\n\n`);
  } catch (error) {
    // Sin sitio donde escribir, al menos que se vea en la consola.
    console.error(text, error);
  }
}

process.on('uncaughtException', (error) => {
  logError(`Programa: ${error.stack ?? error}`);
  console.error(error);
  process.exit(1);
});

async function saveError(req, send) {
  logError((await readBody(req)).toString('utf8'));
  send(200, '');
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
  // Y que una web abierta en otro navegador envíe cambios.
  const { origin } = req.headers;
  if (origin && origin !== `http://${HOST}:${port}`) return send(403, 'Prohibido');

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    return send(400, 'Dirección no válida');
  }
  if (pathname === '/api/info') return send(200, JSON.stringify({ app: APP_ID }), MIME['.json']);
  if (pathname === '/api/session') return openSession(req, res);

  const fail = (error) => {
    logError(`${req.method} ${pathname}: ${error.stack ?? error}`);
    send(500, error.message);
  };
  if (pathname === '/api/errors' && req.method === 'POST') {
    saveError(req, send).catch(fail);
    return;
  }
  const lab = /^\/api\/(labs|blueprints)(?:\/([a-z0-9-]{1,64}))?$/.exec(pathname);
  if (lab && (lab[2] || req.method === 'GET')) {
    handleLabs(req, send, FOLDERS[lab[1]], lab[2]).catch(fail);
    return;
  }
  const capture = /^\/api\/captures\/([a-z0-9-]{1,64})$/.exec(pathname);
  if (capture && req.method === 'PUT') {
    saveCapture(req, send, capture[1]).catch(fail);
    return;
  }
  if (req.method !== 'GET') return send(405, 'Método no permitido');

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
