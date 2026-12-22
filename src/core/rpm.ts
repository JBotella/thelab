const RPM = 60 / (2 * Math.PI);

/** rad/s, como se leen en un cuentarrevoluciones. */
export function formatRpm(spin: number): string {
  const rpm = Math.abs(spin) * RPM;
  const digits = rpm < 99.95 ? 1 : 0;
  return `${rpm.toLocaleString('es', { minimumFractionDigits: digits, maximumFractionDigits: digits })} rpm`;
}
