import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Color,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  ShaderChunk,
  Vector2,
  Vector3,
  type Material,
} from 'three';
import {
  createFlower,
  createTree,
  createTuft,
  type TreeKind,
} from '@/engine/rendering/plantGeometry';
import { COMPOUND } from '@/game/level/dimensions';
import { createGroundCover } from '@/game/level/groundCover';
import type { Level, Tree } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSettingsStore } from '@/state/settingsStore';
import { windOf } from '@/systems/mechanics/wind';

/** Lo que comparten árboles y hierba: el viento, y desde dónde se mira. */
const wind = {
  time: { value: 0 },
  /** Hacia dónde sopla, y m/s. */
  blow: { value: new Vector2() },
  reach: { value: 1 },
};

/**
 * Se mece con el viento, más cuanto más arriba. `bend`: m que se dobla 1 m de planta con 10 m/s.
 * `fades`: se encoge hasta nada al llegar a `reach` m de quien mira.
 */
function sways(material: Material, bend: number, fades: boolean): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.plantTime = wind.time;
    shader.uniforms.plantBlow = wind.blow;
    shader.uniforms.plantReach = wind.reach;
    // Por detrás, una hoja recibe la misma luz que por delante.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
    );
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float plantTime;
uniform vec2 plantBlow;
uniform float plantReach;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  vec3 root = instanceMatrix[3].xyz;
  float tall = length(instanceMatrix[1].xyz);
  ${fades ? 'transformed *= 1.0 - smoothstep(plantReach * 0.6, plantReach, distance(root.xz, cameraPosition.xz));' : ''}
  float force = length(plantBlow);
  float phase = plantTime * (1.1 + force * 0.12) + root.x * 0.35 + root.z * 0.27;
  // Sin viento también respira un poco.
  float gust = sin(phase) * 0.6 + sin(phase * 2.3 + 1.7) * 0.4;
  vec2 lean = plantBlow * (0.55 + 0.45 * gust) + vec2(0.5, 0.3) * gust;
  float high = transformed.y * transformed.y * tall * ${(bend / 10).toFixed(4)};
  vec3 push = vec3(lean.x, 0.0, lean.y) * high;
  mat3 own = mat3(instanceMatrix);
  transformed += transpose(own) * push / dot(own[0], own[0]);
}`,
      );
  };
  material.customProgramCacheKey = () => `plant-${bend}-${fades}`;
}

const UP = new Vector3(0, 1, 0);
/** De todos los verdes, un poco más amarillo o más azul, y más claro o más oscuro. */
const TONES = ['#ffffff', '#f3ffe2', '#e4f5e6', '#fff6d8', '#dfeed8'].map((one) => new Color(one));

function plantForest(trees: readonly Tree[]): InstancedMesh[] {
  const material = new MeshLambertMaterial({ vertexColors: true });
  sways(material, 0.05, false);
  return (['pine', 'oak', 'poplar'] satisfies TreeKind[]).map((kind) => {
    const own = trees.filter((tree) => tree.kind === kind);
    const mesh = new InstancedMesh(createTree(kind), material, own.length);
    own.forEach(({ x, z, height, turn }, i) => {
      const place = new Vector3(x, -0.06, z);
      const wide = height * (0.92 + 0.16 * ((turn * 7) % 1));
      mesh.setMatrixAt(
        i,
        new Matrix4().compose(
          place,
          new Quaternion().setFromAxisAngle(UP, turn),
          new Vector3(wide, height, wide),
        ),
      );
      mesh.setColorAt(i, TONES[Math.floor(turn * 31) % TONES.length]!);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  });
}

/** Casillas de 1 m por lado de la alfombra que acompaña a quien mira, y matas de cada una. */
const SIDE = 44;
const PER_CELL = 4;
/** Parte de las casillas que tienen una flor. */
const BLOOMS = 0.07;
const PETALS = ['#ffffff', '#ffe27a', '#ffffff', '#d9b3f0', '#ffb48a'].map((one) => new Color(one));
/** m de altura desde los que ya no se distinguen las matas. */
const TOO_HIGH = 22;
const modulo = (n: number, by: number) => ((n % by) + by) % by;
const hash = (x: number, z: number, seed: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

/** Hierba alrededor de quien mira: al moverse, las matas que quedan atrás se plantan delante. */
class Lawn {
  readonly mesh: InstancedMesh;
  readonly flowers: InstancedMesh;
  /** Qué casilla del mundo tiene ahora cada hueco. */
  /** Las de todos los huecos, también los que no tienen: solo se dibujan las que hay. */
  private readonly tufts = new Float32Array(SIDE * SIDE * PER_CELL * 16);
  private readonly held = new Int32Array(SIDE * SIDE * 2).fill(0x7fffffff);

  constructor(private readonly isGrass: (x: number, z: number) => boolean) {
    const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
    sways(material, 0.5, true);
    this.mesh = new InstancedMesh(createTuft(), material, SIDE * SIDE * PER_CELL);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    this.flowers = new InstancedMesh(createFlower(), material, SIDE * SIDE);
    this.flowers.frustumCulled = false;
    this.flowers.instanceMatrix.array.fill(0);
    for (let i = 0; i < SIDE * SIDE; i++)
      this.flowers.setColorAt(i, PETALS[Math.floor(hash(i, 3, 7) * PETALS.length)]!);
    wind.reach.value = SIDE / 2 - 0.5;
  }

  /** `isWanted`: con calidad baja, no. */
  attend({ x, y, z }: Vector3, isWanted: boolean): void {
    const isShown = isWanted && y > -0.5 && y < TOO_HIGH;
    this.mesh.visible = this.flowers.visible = isShown;
    if (isShown) this.follow(x, z);
  }

  private follow(x: number, z: number): void {
    const [west, north] = [Math.floor(x) - SIDE / 2, Math.floor(z) - SIDE / 2];
    let changed = false;
    for (let i = west; i < west + SIDE; i++) {
      for (let j = north; j < north + SIDE; j++) {
        const slot = modulo(i, SIDE) * SIDE + modulo(j, SIDE);
        if (this.held[slot * 2] === i && this.held[slot * 2 + 1] === j) continue;
        this.held[slot * 2] = i;
        this.held[slot * 2 + 1] = j;
        this.plant(slot, i, j);
        changed = true;
      }
    }
    if (!changed) return;
    this.gather();
    this.mesh.instanceMatrix.needsUpdate = true;
    this.flowers.instanceMatrix.needsUpdate = true;
  }

  private gather(): void {
    const { tufts, mesh } = this;
    const out = mesh.instanceMatrix.array;
    let count = 0;
    for (let at = 0; at < tufts.length; at += 16) {
      if (tufts[at + 5] === 0) continue;
      out.set(tufts.subarray(at, at + 16), count * 16);
      count++;
    }
    mesh.count = count;
  }

  private plant(slot: number, i: number, j: number): void {
    const out = this.tufts;
    const isTended =
      i > COMPOUND.west && i < COMPOUND.east && j > COMPOUND.north && j < COMPOUND.south;
    for (let k = 0; k < PER_CELL; k++) {
      const [x, z] = [i + hash(i, j, k * 5 + 1), j + hash(i, j, k * 5 + 2)];
      const at = (slot * PER_CELL + k) * 16;
      // A corros: en unos sitios, tupida y alta; en otros, rala.
      const patch = 0.5 + 0.5 * Math.sin(x * 0.31 + Math.sin(z * 0.23) * 2) * Math.cos(z * 0.27);
      const grows = hash(i, j, k * 5 + 3) < 0.45 + patch * 0.55 && this.isGrass(x, z);
      const tall = grows
        ? (0.09 + 0.17 * patch * hash(i, j, k * 5 + 4)) * (isTended ? 0.65 : 1.15)
        : 0;
      const wide = grows ? 0.3 + 0.12 * patch : 0;
      const angle = hash(i, j, k * 5 + 5) * Math.PI * 2;
      const [c, s] = [Math.cos(angle) * wide, Math.sin(angle) * wide];
      out.set([c, 0, -s, 0, 0, tall, 0, 0, s, 0, c, 0, x, -0.06, z, 1], at);
    }
    const [x, z] = [i + hash(i, j, 91), j + hash(i, j, 92)];
    const size = hash(i, j, 93) < BLOOMS && this.isGrass(x, z) ? 0.28 + 0.16 * hash(i, j, 94) : 0;
    this.flowers.instanceMatrix.array.set(
      [size, 0, 0, 0, 0, size, 0, 0, 0, 0, size, 0, x, -0.06, z, 1],
      slot * 16,
    );
  }
}

/** Árboles y hierba, mecidos por el viento que haya. */
export function VegetationView({ level, runtime }: { level: Level; runtime: GameRuntime }) {
  const isPlain = useSettingsStore((state) => state.quality === 'low');
  const forest = useMemo(() => plantForest(level.trees), [level]);
  const lawn = useMemo(() => new Lawn(createGroundCover(level.pieces)), [level]);
  useEffect(
    () => () => {
      for (const one of [...forest, lawn.mesh, lawn.flowers]) {
        one.geometry.dispose();
        (one.material as Material).dispose();
        one.dispose();
      }
    },
    [forest, lawn],
  );

  useFrame(({ camera }, delta) => {
    const { speed, turn } = runtime.breeze;
    wind.time.value += delta;
    const [east, , south] = windOf(speed, turn);
    wind.blow.value.set(east, south);
    lawn.attend(camera.position, !isPlain);
  });

  return (
    <>
      {forest.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <primitive object={lawn.mesh} />
      <primitive object={lawn.flowers} />
    </>
  );
}
