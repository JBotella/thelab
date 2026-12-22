import { isDesktop } from './desktopSession';

/** Un error que se repite en cada fotograma no debe llenar el archivo. */
const MAX_REPORTS = 30;
const seen = new Set<string>();

const describe = (error: unknown) =>
  error instanceof Error ? (error.stack ?? `${error.name}: ${error.message}`) : String(error);

/** Apunta un error en el archivo de la versión de escritorio. No sale de este equipo. */
export function reportError(where: string, error: unknown, detail = ''): void {
  if (!isDesktop) return;
  const text = `${where}: ${describe(error)}${detail}`;
  if (seen.has(text) || seen.size >= MAX_REPORTS) return;
  seen.add(text);
  // Si tampoco contesta el servidor, no queda dónde apuntarlo.
  fetch('/api/errors', { method: 'POST', body: text, keepalive: true }).catch(() => {});
}

/** Todo lo que falla sin que nadie lo recoja. */
export function watchErrors(): void {
  window.addEventListener('error', ({ error, message }) => reportError('Error', error ?? message));
  window.addEventListener('unhandledrejection', ({ reason }) => reportError('Promesa', reason));
  // No sube por el documento: hay que esperarlo en la captura.
  window.addEventListener(
    'webglcontextlost',
    () => reportError('Gráficos', 'el navegador ha perdido el contexto WebGL'),
    true,
  );
}
