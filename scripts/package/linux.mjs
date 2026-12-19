// THE LAB para Linux (x64 y ARM64), con el Node.js oficial dentro. Se crea desde cualquier sistema.
// Resultado: release/TheLab-Linux/ y release/TheLab-<versión>-Linux.tar.gz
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
  writeTarGz,
} from './common.mjs';

const OUT = path.join(RELEASE, 'TheLab-Linux');
const APP = path.join(OUT, 'app');
const TGZ = path.join(RELEASE, `TheLab-${VERSION}-Linux.tar.gz`);
const ARCHS = ['x64', 'arm64'];

const LAUNCHER = `#!/bin/bash
DIR="$(dirname "$(readlink -f "$0")")"
case "$(uname -m)" in
  x86_64|amd64) ARCH=x64 ;;
  aarch64|arm64) ARCH=arm64 ;;
  *) echo "THE LAB no tiene versión para este procesador ($(uname -m))."; exit 1 ;;
esac
exec "$DIR/app/node-$ARCH" "$DIR/app/server.cjs"
`;

const SHORTCUT = `#!/bin/bash
# Añade THE LAB al menú de aplicaciones. Si mueves la carpeta, vuelve a ejecutarlo.
DIR="$(dirname "$(readlink -f "$0")")"
APPS="\${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$APPS"
cat > "$APPS/thelab.desktop" <<END
[Desktop Entry]
Type=Application
Name=THE LAB
Comment=Sandbox 3D de ingeniería y ciencia
Exec="$DIR/TheLab"
Icon=$DIR/app/thelab.png
Terminal=false
Categories=Game;
END
echo "Listo: THE LAB está en el menú de aplicaciones."
`;

const README = `THE LAB ${VERSION} PARA LINUX

1. Descomprime el .tar.gz en tu carpeta personal.
2. Ejecuta ./TheLab desde la carpeta.
3. Para tenerlo en el menú de aplicaciones, ejecuta una vez ./crear-acceso-directo.sh

Necesita Google Chrome, Chromium, Microsoft Edge o Brave; si no hay ninguno, se abre en el
navegador predeterminado. Funciona en Linux de 64 bits, x86-64 o ARM.
`;

step('Node.js oficial para Linux (se descarga la primera vez)');
resetDir(OUT);
fs.mkdirSync(APP);
for (const arch of ARCHS) {
  fs.writeFileSync(path.join(APP, `node-${arch}`), await officialNode(`linux-${arch}`));
}

step('Montando la carpeta');
fs.copyFileSync(SERVER, path.join(APP, 'server.cjs'));
fs.cpSync(WEB, path.join(APP, 'web'), { recursive: true });
fs.writeFileSync(path.join(APP, 'thelab.png'), iconPng(256));
fs.writeFileSync(path.join(OUT, 'TheLab'), LAUNCHER);
fs.writeFileSync(path.join(OUT, 'crear-acceso-directo.sh'), SHORTCUT);
fs.writeFileSync(path.join(OUT, 'LEEME.txt'), README);

step('Comprimiendo');
const executables = ['TheLab', 'crear-acceso-directo.sh', ...ARCHS.map((a) => `app/node-${a}`)];
writeTarGz(TGZ, OUT, 'TheLab-Linux', new Set(executables));
console.log(`  ${TGZ} (${megabytes(TGZ)})`);
