/**
 * Convierte el tiempo variable de cada frame en pasos de duración fija. Así la simulación
 * se comporta igual a 30 que a 240 FPS.
 */
export class FixedStepper {
  private accumulator = 0;

  constructor(
    readonly stepSize: number,
    /** Límite por frame: tras un parón se pierde tiempo en lugar de bloquear el navegador. */
    private readonly maxSteps: number,
  ) {}

  /** Ejecuta los pasos pendientes y devuelve la fracción [0, 1) para interpolar el render. */
  advance(delta: number, step: (dt: number) => void): number {
    this.accumulator = Math.min(this.accumulator + delta, this.stepSize * this.maxSteps);
    // La tolerancia evita perder un paso por el redondeo al acumular.
    while (this.accumulator >= this.stepSize - 1e-9) {
      step(this.stepSize);
      this.accumulator = Math.max(0, this.accumulator - this.stepSize);
    }
    return this.accumulator / this.stepSize;
  }
}
