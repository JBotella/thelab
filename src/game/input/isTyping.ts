/** El jugador está escribiendo en un campo: las teclas no son órdenes del juego. */
export function isTyping({ target }: KeyboardEvent): boolean {
  return target instanceof HTMLElement && target.matches('input, select, textarea');
}
