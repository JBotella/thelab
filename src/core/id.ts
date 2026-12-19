/** Identificador único de 128 bits. No usa randomUUID porque exige HTTPS fuera de localhost. */
export function createId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
