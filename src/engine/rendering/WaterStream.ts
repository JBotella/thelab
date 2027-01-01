import {
  BufferAttribute,
  BufferGeometry,
  DodecahedronGeometry,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  Vector3,
  type ColorRepresentation,
} from 'three';

const SEGMENTS = 28;
const SIDES = 10;
const RINGS = 3;
const DROPS = 30;
const GRAVITY = 9.81;
/** s que dura una salpicadura, y una onda. */
const SPLASH = 0.34;
const RIPPLE = 0.9;
/** Ángulo de una gota a la siguiente: reparte sin repetir. */
const GOLDEN = 2.399963;

export interface StreamShape {
  readonly from: Vector3;
  /** m/s al salir. */
  readonly velocity: Vector3;
  /** Altura de lo que lo recibe: el agua, o el suelo. */
  readonly surface: number;
  /** Radio al salir. */
  readonly radius: number;
  /** m que puede avanzar a lo largo sin dar en la pared de enfrente. */
  readonly reach: number;
  /** s, para que corra. */
  readonly time: number;
}

/**
 * Agua que sale de una boca: cae en parábola y se estrecha al acelerar, hasta donde da, con sus
 * salpicaduras y sus ondas. Si la boca está sumergida, un chorro que se abre y burbujas que suben.
 */
export class WaterStream {
  readonly group = new Group();
  private readonly tube: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly rings: Mesh<RingGeometry, MeshBasicMaterial>[];
  private readonly drops: InstancedMesh<DodecahedronGeometry, MeshStandardMaterial>;
  private readonly holder = new Object3D();
  private readonly center = new Vector3();
  private readonly way = new Vector3();
  private readonly side = new Vector3();
  private readonly up = new Vector3();
  private readonly out = new Vector3();
  private readonly pace = new Vector3();

  constructor() {
    const geometry = new BufferGeometry();
    for (const name of ['position', 'normal']) {
      const attribute = new BufferAttribute(new Float32Array((SEGMENTS + 1) * SIDES * 3), 3);
      geometry.setAttribute(name, attribute.setUsage(DynamicDrawUsage));
    }
    const index: number[] = [];
    for (let i = 0; i < SEGMENTS; i++)
      for (let k = 0; k < SIDES; k++) {
        const [a, b] = [i * SIDES + k, i * SIDES + ((k + 1) % SIDES)];
        index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
      }
    geometry.setIndex(index);
    const water = { roughness: 0.06, metalness: 0.1, transparent: true, depthWrite: false };
    this.tube = new Mesh(geometry, new MeshStandardMaterial({ ...water, opacity: 0.8 }));
    const ring = new RingGeometry(0.88, 1, 36);
    this.rings = Array.from({ length: RINGS }, () => {
      const one = new Mesh(
        ring,
        new MeshBasicMaterial({ color: '#2a86b8', transparent: true, depthWrite: false }),
      );
      one.rotation.x = -Math.PI / 2;
      return one;
    });
    this.drops = new InstancedMesh(
      new DodecahedronGeometry(1, 0),
      new MeshStandardMaterial({ ...water, color: '#eaf7ff', opacity: 0.95, emissive: '#5b7f92' }),
      DROPS,
    );
    this.group.add(this.tube, ...this.rings, this.drops);
    for (const one of this.group.children) {
      // Cambian de forma en cada imagen.
      one.frustumCulled = false;
      one.renderOrder = 2;
    }
    this.group.visible = false;
  }

  tint(color: ColorRepresentation): void {
    this.tube.material.color.set(color);
  }

  hide(): void {
    this.group.visible = false;
  }

  show(shape: StreamShape): void {
    this.group.visible = true;
    const drop = shape.from.y - shape.surface;
    if (drop > shape.radius * 0.5) this.fall(shape, drop);
    else this.plunge(shape);
  }

  private fall({ from, velocity, radius, reach, time }: StreamShape, drop: number): void {
    const { pace } = this;
    pace.copy(velocity);
    // Si con esa velocidad diera en la pared de enfrente, se queda antes de ella.
    for (let i = 0; i < 2; i++) {
      const flat = Math.hypot(pace.x, pace.z) * fallTime(pace.y, drop);
      if (flat > reach) pace.multiplyScalar(reach / flat);
    }
    const lasts = fallTime(pace.y, drop);
    const start = Math.max(0.4, pace.length());
    this.sweep((share) => {
      const t = share * lasts;
      this.center.set(
        from.x + pace.x * t,
        from.y + pace.y * t - (GRAVITY * t * t) / 2,
        from.z + pace.z * t,
      );
      this.way.set(pace.x, pace.y - GRAVITY * t, pace.z);
      const speed = Math.max(start, this.way.length());
      const along = from.y - this.center.y + Math.hypot(pace.x, pace.z) * t;
      const wave = Math.sin(along / (radius * 2.2) - time * 26) * 0.6;
      const other = Math.sin(along / (radius * 5.1) - time * 17);
      return radius * Math.sqrt(start / speed) * (1 + 0.1 * (wave + other));
    });
    this.tube.material.opacity = 0.8;

    const { x, y, z } = this.center;
    this.rings.forEach((ring, i) => {
      const age = (time / RIPPLE + i / RINGS) % 1;
      ring.visible = true;
      ring.position.set(x, y + radius * 0.05, z);
      ring.scale.setScalar(radius * (1.5 + age * 11));
      ring.material.opacity = 0.38 * (1 - age);
    });
    const leap = Math.min(2.4, 0.45 * this.way.length());
    this.place((i) => {
      const age = (time / SPLASH + i * 0.618) % 1;
      const t = age * SPLASH;
      const angle = i * GOLDEN + Math.floor(time / SPLASH + i * 0.618) * 1.7;
      const rise = leap * (0.55 + 0.45 * Math.sin(i * 7.3) ** 2);
      const away = radius * 1.2 + rise * 0.6 * t;
      const height = rise * t - (GRAVITY * t * t) / 2;
      this.holder.position.set(
        x + Math.cos(angle) * away,
        y + Math.max(0, height),
        z + Math.sin(angle) * away,
      );
      return height > 0 ? Math.max(radius, 0.02) * (0.3 + 0.25 * Math.sin(i * 3.1) ** 2) : 0;
    });
  }

  private plunge({ from, velocity, surface, radius, reach, time }: StreamShape): void {
    const speed = velocity.length();
    const long = Math.min(reach, radius * (6 + 5 * Math.min(4, speed)));
    this.pace.copy(velocity).normalize();
    this.sweep((share) => {
      this.center.copy(from).addScaledVector(this.pace, share * long);
      this.way.copy(this.pace);
      const wave = Math.sin(share * 16 - time * 14);
      return radius * (0.9 + share * 1.6 + 0.14 * wave * share);
    });
    this.tube.material.opacity = 0.3;
    for (const ring of this.rings) ring.visible = false;
    this.place((i) => {
      const age = (time * (0.7 + 0.3 * Math.sin(i * 5.7) ** 2) + i * 0.618) % 1;
      const angle = i * GOLDEN;
      const spread = radius * (0.3 + age * 2);
      // Frenan enseguida, y suben.
      const along = long * (1 - (1 - age) ** 2) * 1.1;
      this.holder.position
        .copy(from)
        .addScaledVector(this.pace, Math.min(along, reach))
        .add(this.out.set(Math.cos(angle) * spread, 0, Math.sin(angle) * spread));
      this.holder.position.y = Math.min(
        surface,
        from.y + Math.sin(angle * 2) * spread * 0.5 + 0.35 * age * age,
      );
      return radius * (0.12 + 0.14 * Math.sin(i * 3.1) ** 2) * Math.min(1, age * 8);
    });
  }

  /** `at`: deja en `center` y `way` el centro y el sentido en esa parte del camino, y da su radio. */
  private sweep(at: (share: number) => number): void {
    const { geometry } = this.tube;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const { side, up, out, way, center } = this;
    for (let i = 0; i <= SEGMENTS; i++) {
      const radius = at(i / SEGMENTS);
      way.normalize();
      if (i === 0) side.set(-way.z, 0, way.x);
      side.addScaledVector(way, -side.dot(way));
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0).addScaledVector(way, -way.x);
      side.normalize();
      up.crossVectors(way, side);
      for (let k = 0; k < SIDES; k++) {
        const angle = (k / SIDES) * 2 * Math.PI;
        out.set(0, 0, 0).addScaledVector(side, Math.cos(angle));
        out.addScaledVector(up, Math.sin(angle));
        normal.setXYZ(i * SIDES + k, out.x, out.y, out.z);
        out.multiplyScalar(radius).add(center);
        position.setXYZ(i * SIDES + k, out.x, out.y, out.z);
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
  }

  /** `at`: deja en `holder` el sitio de esa gota y da su tamaño. */
  private place(at: (i: number) => number): void {
    for (let i = 0; i < DROPS; i++) {
      this.holder.scale.setScalar(at(i));
      this.holder.updateMatrix();
      this.drops.setMatrixAt(i, this.holder.matrix);
    }
    this.drops.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.tube.geometry.dispose();
    this.tube.material.dispose();
    this.rings[0]!.geometry.dispose();
    for (const { material } of this.rings) material.dispose();
    this.drops.geometry.dispose();
    this.drops.material.dispose();
    this.drops.dispose();
  }
}

/** s que tarda en bajar eso algo que sale a esa velocidad hacia arriba. */
export const fallTime = (upwards: number, drop: number): number =>
  (upwards + Math.sqrt(upwards ** 2 + 2 * GRAVITY * Math.max(0, drop))) / GRAVITY;
