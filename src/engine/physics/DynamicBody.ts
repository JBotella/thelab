import type RAPIER from '@dimforge/rapier3d-compat';
import { interpolate, type Transform, type Vec3 } from '@/core/math';

/** Cuerpo que se mueve por la física. Guarda las dos últimas poses para interpolar el render. */
export class DynamicBody {
  private previous: Transform;
  private current: Transform;
  /** Velocidades guardadas mientras está congelado. */
  private frozen: { linear: RAPIER.Vector; angular: RAPIER.Vector } | null = null;

  constructor(
    private readonly body: RAPIER.RigidBody,
    initial: Transform,
    /** Tipos de cuerpo de Rapier, que este módulo no importa en ejecución. */
    private readonly types: { fixed: RAPIER.RigidBodyType; dynamic: RAPIER.RigidBodyType },
  ) {
    // No se lee de Rapier: con precisión simple no sería exactamente la del documento.
    this.previous = this.current = initial;
  }

  get handle(): number {
    return this.body.handle;
  }

  /** kg */
  get mass(): number {
    return this.body.mass();
  }

  /** m/s */
  get velocity(): Vec3 {
    const { x, y, z } = this.frozen?.linear ?? this.body.linvel();
    return [x, y, z];
  }

  /** Altura del centro, en metros. */
  get height(): number {
    return this.current.position[1];
  }

  /** Cambió de sitio en el último paso. */
  get moving(): boolean {
    return this.previous !== this.current;
  }

  /** Después de cada paso de física. */
  capture(): void {
    this.previous = this.current;
    if (!this.frozen && this.body.isEnabled() && !this.body.isSleeping())
      this.current = this.read();
  }

  poseAt(alpha: number): Transform {
    return this.moving ? interpolate(this.previous, this.current, alpha) : this.current;
  }

  /** Lo detiene en el sitio, como parte del escenario, sin perder su velocidad. */
  freeze(): void {
    if (this.frozen) return;
    this.frozen = { linear: this.body.linvel(), angular: this.body.angvel() };
    this.body.setBodyType(this.types.fixed, false);
    this.previous = this.current;
  }

  unfreeze(): void {
    if (!this.frozen) return;
    const { linear, angular } = this.frozen;
    this.frozen = null;
    this.body.setBodyType(this.types.dynamic, true);
    this.body.setLinvel(linear, true);
    this.body.setAngvel(angular, true);
  }

  /** Deja de simularlo, por ejemplo si ha caído fuera del laboratorio. */
  disable(): void {
    this.body.setEnabled(false);
  }

  private read(): Transform {
    const { x, y, z } = this.body.translation();
    const q = this.body.rotation();
    return { position: [x, y, z], rotation: [q.x, q.y, q.z, q.w] };
  }
}
