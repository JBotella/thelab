/**
 * En la versión de escritorio, mantiene una conexión abierta con desktop/server.cjs. Cuando
 * se cierra la última ventana, la conexión cae y el programa termina solo.
 */
export function connectDesktopSession(): void {
  if (new URLSearchParams(location.search).has('desktop')) new EventSource('/api/session');
}
