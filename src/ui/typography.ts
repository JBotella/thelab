/**
 * Con espacios que no se parten, ni una fórmula ni una cifra con su unidad quedan repartidas entre
 * dos líneas.
 */
export const whole = (text: string) =>
  text
    .replace(/ ([·=/<>×+−→]) /g, '\u00a0$1\u00a0')
    .replace(/(\d) (?=(?:rpm|bar|°C|cm|m\/s²|[msAVWΩL%])(?![\p{L}\p{N}]))/gu, '$1\u00a0');
