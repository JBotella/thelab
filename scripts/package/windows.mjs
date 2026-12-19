// TheLab.exe: el juego entero en un solo programa, sin instalar nada (Node.js SEA).
// Resultado: release/TheLab-Windows/ y release/TheLab-<versión>-Windows.zip
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  CACHE,
  iconPng,
  listTree,
  megabytes,
  RELEASE,
  resetDir,
  SERVER,
  step,
  VERSION,
  WEB,
  writeZip,
} from './common.mjs';

const OUT = path.join(RELEASE, 'TheLab-Windows');
const EXE = path.join(OUT, 'TheLab.exe');
const ZIP = path.join(RELEASE, `TheLab-${VERSION}-Windows.zip`);
const TOOLS = path.join(CACHE, 'tools');

const README = `THE LAB ${VERSION}

Doble clic en TheLab.exe para jugar. No hace falta instalar nada.
El juego se abre en su propia ventana usando Chrome o Edge (Edge ya viene con Windows).
Al cerrar la ventana, el programa termina solo a los pocos segundos.

Si Windows avisa "Windows protegió su PC", pulsa "Más información" y "Ejecutar de todas formas":
aparece porque el programa no lleva firma digital.
`;

const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' });

function installTools() {
  if (fs.existsSync(path.join(TOOLS, 'node_modules/rcedit'))) return;
  fs.mkdirSync(TOOLS, { recursive: true });
  fs.writeFileSync(path.join(TOOLS, 'package.json'), '{"private":true}');
  execFileSync('npm install --no-audit --no-fund postject@1.0.0-alpha.6 rcedit@4.0.1', {
    cwd: TOOLS,
    stdio: 'inherit',
    shell: true,
  });
}

/** Archivo .ico con varios tamaños en PNG. */
function ico() {
  const images = [256, 48, 32, 16].map((size) => ({ size, data: iconPng(size) }));
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  for (const [i, { size, data }] of images.entries()) {
    const at = 6 + i * 16;
    header[at] = header[at + 1] = size % 256; // 0 significa 256
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(data.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += data.length;
  }
  return Buffer.concat([header, ...images.map(({ data }) => data)]);
}

/** Marca el .exe como programa de ventanas para que no abra una consola. */
function hideConsole(file) {
  const handle = fs.openSync(file, 'r+');
  const pointer = Buffer.alloc(4);
  fs.readSync(handle, pointer, 0, 4, 0x3c);
  const subsystem = pointer.readUInt32LE(0) + 4 + 20 + 68;
  fs.writeSync(handle, Buffer.from([2, 0]), 0, 2, subsystem);
  fs.closeSync(handle);
}

if (process.platform !== 'win32') throw new Error('El .exe solo se puede crear desde Windows');

step('Herramientas (se descargan la primera vez)');
installTools();

step('Creando TheLab.exe');
resetDir(OUT);
const blob = path.join(CACHE, 'thelab.blob');
const config = path.join(CACHE, 'sea-config.json');
const icon = path.join(CACHE, 'thelab.ico');
const files = listTree(WEB).filter((file) => !file.endsWith('/'));
const assets = Object.fromEntries(files.map((file) => [file, path.join(WEB, file)]));
fs.writeFileSync(
  config,
  JSON.stringify({ main: SERVER, output: blob, disableExperimentalSEAWarning: true, assets }),
);
fs.writeFileSync(icon, ico());
run(process.execPath, ['--experimental-sea-config', config]);
fs.copyFileSync(process.execPath, EXE);

const info = {
  FileDescription: 'THE LAB',
  ProductName: 'THE LAB',
  OriginalFilename: 'TheLab.exe',
  InternalName: 'TheLab',
  CompanyName: 'THE LAB',
  LegalCopyright: '',
};
run(path.join(TOOLS, 'node_modules/rcedit/bin/rcedit-x64.exe'), [
  EXE,
  '--set-icon',
  icon,
  '--set-file-version',
  VERSION,
  '--set-product-version',
  VERSION,
  ...Object.entries(info).flatMap(([key, value]) => ['--set-version-string', key, value]),
]);
run(process.execPath, [
  path.join(TOOLS, 'node_modules/postject/dist/cli.js'),
  EXE,
  'NODE_SEA_BLOB',
  blob,
  '--sentinel-fuse',
  'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2',
]);
hideConsole(EXE);
// CRLF y BOM: se lee bien en cualquier versión del Bloc de notas.
fs.writeFileSync(path.join(OUT, 'LEEME.txt'), `\ufeff${README.replaceAll('\n', '\r\n')}`);

step('Comprimiendo');
writeZip(ZIP, OUT, new Set());
console.log(`  ${EXE} (${megabytes(EXE)})\n  ${ZIP} (${megabytes(ZIP)})`);
