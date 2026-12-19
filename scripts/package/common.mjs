// Piezas comunes a las tres plataformas.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const WEB = path.join(ROOT, 'dist');
export const SERVER = path.join(ROOT, 'desktop/server.cjs');
export const RELEASE = path.join(ROOT, 'release');
export const CACHE = path.join(RELEASE, '.cache');
export const { version: VERSION } = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'),
);

export const step = (message) => console.log(`\n> ${message}`);
export const megabytes = (file) => `${Math.round(fs.statSync(file).size / 1048576)} MB`;

/** Deja vacía una carpeta generada dentro de release/. */
export function resetDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

/** Rutas relativas (con /) de una carpeta; los directorios terminan en "/". */
export function listTree(dir, prefix = '') {
  return fs
    .readdirSync(path.join(dir, prefix), { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((entry) => {
      const relative = prefix + entry.name;
      return entry.isDirectory() ? [`${relative}/`, ...listTree(dir, `${relative}/`)] : [relative];
    });
}

// ---------- Node.js oficial ----------
async function download(url, file) {
  if (fs.existsSync(file)) return;
  console.log(`  descargando ${url}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`No se pudo descargar ${url} (${response.status})`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.part`, Buffer.from(await response.arrayBuffer()));
  fs.renameSync(`${file}.part`, file);
}

/** Binario de Node.js para otra plataforma, comprobado con la suma publicada. */
export async function officialNode(platform) {
  const release = process.version;
  const name = `node-${release}-${platform}.tar.gz`;
  const archive = path.join(CACHE, name);
  const sums = path.join(CACHE, `SHASUMS256-${release}.txt`);
  await download(`https://nodejs.org/dist/${release}/SHASUMS256.txt`, sums);
  await download(`https://nodejs.org/dist/${release}/${name}`, archive);

  const expected = fs
    .readFileSync(sums, 'utf8')
    .split('\n')
    .find((line) => line.endsWith(`  ${name}`))
    ?.split(' ')[0];
  const actual = createHash('sha256').update(fs.readFileSync(archive)).digest('hex');
  if (actual !== expected) {
    fs.rmSync(archive);
    throw new Error(`${name} no coincide con la suma oficial; se ha borrado, vuelve a intentarlo`);
  }
  return extractFromTar(archive, `node-${release}-${platform}/bin/node`);
}

function extractFromTar(archive, wanted) {
  const tar = zlib.gunzipSync(fs.readFileSync(archive));
  for (let offset = 0; offset + 512 <= tar.length;) {
    const field = (from, to) => tar.toString('utf8', offset + from, offset + to).split('\0')[0];
    const size = parseInt(field(124, 136).trim() || '0', 8);
    if (field(0, 100) === wanted) return tar.subarray(offset + 512, offset + 512 + size);
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error(`No se encuentra ${wanted} en ${path.basename(archive)}`);
}

// ---------- Icono: la L naranja de public/favicon.svg ----------
function png(size, pixel) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) raw.set(pixel(x, y), y * stride + 1 + x * 4);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** margin: borde transparente como fracción del lado (los iconos de Mac lo llevan). */
export function iconPng(size, margin = 0) {
  const scale = 32 / (size * (1 - margin * 2));
  return png(size, (px, py) => {
    const x = (px + 0.5 - size * margin) * scale;
    const y = (py + 0.5 - size * margin) * scale;
    const cornerX = Math.max(5 - x, x - 27, 0);
    const cornerY = Math.max(5 - y, y - 27, 0);
    if (Math.hypot(cornerX, cornerY) > 5) return [0, 0, 0, 0];
    const inL = x >= 8 && y >= 7 && y < 25 && (x < 13 || (x < 24 && y >= 20));
    return inL ? [255, 122, 26, 255] : [20, 24, 27, 255];
  });
}

// ---------- Archivos comprimidos con permisos de Unix ----------
// El zip de Windows no guarda el permiso de ejecución, y sin él no se abrirían en Mac ni Linux.
const DIR_MODE = 0o755;
const fileMode = (relative, executables) => (executables.has(relative) ? 0o755 : 0o644);

export function writeZip(file, dir, executables) {
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const entries = listTree(dir);
  const body = [];
  const central = [];
  let offset = 0;
  for (const relative of entries) {
    const isDir = relative.endsWith('/');
    const name = Buffer.from(relative);
    const data = isDir ? Buffer.alloc(0) : fs.readFileSync(path.join(dir, relative));
    const packed = isDir ? data : zlib.deflateRawSync(data, { level: 9 });
    // Campos que comparten la cabecera local y la del directorio central.
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(0x0800, 2); // nombres en UTF-8
    shared.writeUInt16LE(isDir ? 0 : 8, 4);
    shared.writeUInt16LE(time, 6);
    shared.writeUInt16LE(date, 8);
    shared.writeUInt32LE(zlib.crc32(data), 10);
    shared.writeUInt32LE(packed.length, 14);
    shared.writeUInt32LE(data.length, 18);
    shared.writeUInt16LE(name.length, 22);

    const record = Buffer.concat([Buffer.from('PK\x03\x04'), shared, name, packed]);
    const mode = isDir ? 0o040000 | DIR_MODE : 0o100000 | fileMode(relative, executables);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(((mode << 16) | (isDir ? 0x10 : 0)) >>> 0, 6);
    tail.writeUInt32LE(offset, 10);
    // "Creado en": 3 = Unix, para que se respeten los permisos.
    central.push(Buffer.from('PK\x01\x02'), Buffer.from([20, 3]), shared, tail, name);
    body.push(record);
    offset += record.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  fs.writeFileSync(file, Buffer.concat([...body, directory, end]));
}

/** El contenido va dentro de una carpeta `rootName`, como es habitual en Linux. */
export function writeTarGz(file, dir, rootName, executables) {
  const blocks = [];
  for (const relative of ['', ...listTree(dir)]) {
    const isDir = relative === '' || relative.endsWith('/');
    const name = `${rootName}/${relative}`;
    if (Buffer.byteLength(name) > 100) throw new Error(`Ruta demasiado larga: ${name}`);
    const data = isDir ? Buffer.alloc(0) : fs.readFileSync(path.join(dir, relative));
    const header = Buffer.alloc(512);
    const octal = (value, at, length) =>
      header.write(value.toString(8).padStart(length - 1, '0'), at);
    header.write(name, 0);
    octal(isDir ? DIR_MODE : fileMode(relative, executables), 100, 8);
    octal(0, 108, 8);
    octal(0, 116, 8);
    octal(data.length, 124, 12);
    octal(Math.floor(Date.now() / 1000), 136, 12);
    header.write(isDir ? '5' : '0', 156);
    header.write('ustar\x0000', 257, 'latin1');
    header.fill(' ', 148, 156);
    octal(
      header.reduce((sum, byte) => sum + byte, 0),
      148,
      7,
    );
    header[154] = 0;
    blocks.push(header, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  fs.writeFileSync(file, zlib.gzipSync(Buffer.concat(blocks), { level: 9 }));
}
