// Lo usa TheLab.vbs: compila el juego si el código ha cambiado y lo abre en su propia ventana.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
// Sin consola a la vista, los fallos van a un archivo y TheLab.vbs avisa al ver el código 1.
process.on('uncaughtException', (error) => {
  const output = [error.stack, error.stdout, error.stderr].filter(Boolean).join('\n\n');
  fs.writeFileSync(path.join(ROOT, 'thelab.log'), output);
  process.exit(1);
});

const SOURCES = ['src', 'public', 'index.html', 'vite.config.ts', 'package-lock.json'];

function lastChange(target) {
  const stats = fs.statSync(target);
  if (!stats.isDirectory()) return stats.mtimeMs;
  // La fecha de la carpeta también cuenta: cambia al borrar archivos.
  const children = fs.readdirSync(target).map((name) => lastChange(path.join(target, name)));
  return Math.max(stats.mtimeMs, ...children);
}

const built = path.join(ROOT, 'dist/index.html');
const builtAt = fs.existsSync(built) ? fs.statSync(built).mtimeMs : 0;
const run = (command) => execSync(command, { cwd: ROOT, stdio: 'pipe' });

if (SOURCES.some((source) => lastChange(path.join(ROOT, source)) > builtAt)) {
  if (!fs.existsSync(path.join(ROOT, 'node_modules'))) run('npm ci');
  run('npx vite build');
}
createRequire(import.meta.url)('../desktop/server.cjs');
