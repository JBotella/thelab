/** La página la ha abierto la versión de escritorio (desktop/server.cjs). */
export const isDesktop = new URLSearchParams(location.search).has('desktop');

/**
 * Mantiene una conexión abierta con el servidor. Cuando se cierra la última ventana, la
 * conexión cae y el programa termina solo.
 */
export function connectDesktopSession(): void {
  if (isDesktop) new EventSource('/api/session');
}
