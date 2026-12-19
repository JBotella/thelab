import { download } from './download';

/** «Mi máquina», a las 10:22:33 → «mi-maquina-2026-12-19-10-22-33». */
export function captureName(lab: string, when: Date): string {
  const title = lab
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-|-$/g, '');
  const two = (value: number) => String(value).padStart(2, '0');
  const time = [when.getMonth() + 1, when.getDate(), when.getHours(), when.getMinutes()];
  const parts = [title || 'captura', when.getFullYear(), ...time.map(two), two(when.getSeconds())];
  return parts.join('-');
}

/** Guarda una imagen y devuelve dónde: un archivo en la versión de escritorio, o una descarga. */
export async function saveCapture(desktop: boolean, name: string, image: Blob): Promise<string> {
  if (!desktop) {
    download(`${name}.png`, image);
    return 'tus descargas';
  }
  const response = await fetch(`/api/captures/${name}`, { method: 'PUT', body: image });
  if (!response.ok) throw new Error(await response.text());
  return response.text();
}
