// TheLab.app para Mac (Apple Silicon e Intel), con el Node.js oficial dentro. Se crea desde
// cualquier sistema: los binarios no se modifican y conservan la firma de Node.js.
// Resultado: release/TheLab-Mac/ y release/TheLab-<versión>-Mac.zip
import fs from 'node:fs';
import path from 'node:path';
import {
  iconPng,
  megabytes,
  officialNode,
  RELEASE,
  resetDir,
  SERVER,
  step,
  VERSION,
  WEB,
  writeZip,
} from './common.mjs';

const OUT = path.join(RELEASE, 'TheLab-Mac');
const CONTENTS = path.join(OUT, 'TheLab.app/Contents');
const RESOURCES = path.join(CONTENTS, 'Resources');
const ZIP = path.join(RELEASE, `TheLab-${VERSION}-Mac.zip`);
const ARCHS = ['arm64', 'x64'];

const LAUNCHER = `#!/bin/bash
RES="$(cd "$(dirname "$0")/../Resources" && pwd)"
if [ "$(uname -m)" = "arm64" ]; then ARCH=arm64; else ARCH=x64; fi
mkdir -p "$HOME/Library/Logs"
exec "$RES/node-$ARCH" "$RES/server.cjs" >"$HOME/Library/Logs/TheLab.log" 2>&1
`;

const PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>THE LAB</string>
  <key>CFBundleDisplayName</key><string>THE LAB</string>
  <key>CFBundleIdentifier</key><string>local.thelab.game</string>
  <key>CFBundleExecutable</key><string>TheLab</string>
  <key>CFBundleIconFile</key><string>thelab</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>${VERSION}</string>
  <key>CFBundleVersion</key><string>${VERSION}</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
`;

const README = `THE LAB ${VERSION} PARA MAC

1. Descomprime el .zip y arrastra TheLab.app a Aplicaciones.
2. Doble clic para jugar. Necesita Google Chrome, Microsoft Edge, Brave o Chromium; si no hay
   ninguno, se abre en el navegador predeterminado.

La primera vez, el Mac avisa de que no puede comprobar quién ha hecho la aplicación, porque no
está firmada por Apple:
  - macOS 15 o más nuevo: intenta abrirla, ve a Ajustes del Sistema > Privacidad y seguridad y
    pulsa "Abrir igualmente".
  - macOS 14 o anterior: Control + clic sobre TheLab > Abrir > Abrir.
  - Si dice que está dañada, ejecuta en Terminal: xattr -cr /Applications/TheLab.app

Si algo falla, el registro está en ~/Library/Logs/TheLab.log
`;

function icns() {
  const block = (tag, data) => {
    const header = Buffer.alloc(8);
    header.write(tag);
    header.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([header, data]);
  };
  const sizes = { ic07: 128, ic08: 256, ic09: 512, ic10: 1024 };
  const images = Object.entries(sizes).map(([tag, size]) => block(tag, iconPng(size, 0.1)));
  return block('icns', Buffer.concat(images));
}

step('Node.js oficial para Mac (se descarga la primera vez)');
resetDir(OUT);
fs.mkdirSync(path.join(CONTENTS, 'MacOS'), { recursive: true });
fs.mkdirSync(RESOURCES);
for (const arch of ARCHS) {
  fs.writeFileSync(path.join(RESOURCES, `node-${arch}`), await officialNode(`darwin-${arch}`));
}

step('Montando TheLab.app');
fs.writeFileSync(path.join(CONTENTS, 'MacOS/TheLab'), LAUNCHER);
fs.writeFileSync(path.join(CONTENTS, 'Info.plist'), PLIST);
fs.writeFileSync(path.join(RESOURCES, 'thelab.icns'), icns());
fs.copyFileSync(SERVER, path.join(RESOURCES, 'server.cjs'));
fs.cpSync(WEB, path.join(RESOURCES, 'web'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'LEEME.txt'), README);

step('Comprimiendo');
const executables = ['MacOS/TheLab', ...ARCHS.map((arch) => `Resources/node-${arch}`)];
writeZip(ZIP, OUT, new Set(executables.map((file) => `TheLab.app/Contents/${file}`)));
console.log(`  ${ZIP} (${megabytes(ZIP)})`);
