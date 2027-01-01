import {
  type AnimationAction,
  AnimationMixer,
  type Bone,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  TorusGeometry,
  Vector3,
} from 'three';
import { SLOTS, type Look, type Slot, type Tint } from '@/entities/appearance';
import { gaitAt, STANDING, type Posture } from './posture';
import { STUBBLE } from './heads';
import { clothOf, type Wardrobe } from './wardrobe';

/** Parte del ciclo que lleva de adelanto el modelo corriendo al modelo andando. */
const RUN_AHEAD = 0.45;
/** Pelo que en el modelo lleva el nombre de otro color. */
const HAIR = /^(Hair|Eyebrows|Moustache|Stubble)/;
const DYED: Readonly<Record<string, readonly string[]>> = {
  hombre_Punk: ['Red', 'Red_Dark'],
  mujer_Punk: ['Pink'],
  mujer_Formal: ['Red'],
  mujer_Worker: ['DarkBrown'],
};
/** m, en el modelo en reposo: entre los dos ojos y la distancia de cada uno al centro. */
const EYES = new Vector3(0, 1.677, 0.158);
const EYE_SPREAD = 0.036;

const SIDEWAYS = new Vector3(1, 0, 0);
const turn = new Quaternion();
const frame = new Quaternion();
const matrix = new Matrix4();

/** Pelo al rape: puntitos de su color sobre la piel. De lejos se funden en un tono intermedio. */
function crop(look: MeshStandardMaterial, skin: Color): void {
  look.onBeforeCompile = (shader) => {
    shader.uniforms.under = { value: skin };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 onHead;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nonHead = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 onHead;
        uniform vec3 under;
        float speck(vec3 cell) {
          return fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 grid = onHead * 620.0;
        float blur = smoothstep(0.35, 1.1, length(fwidth(grid)));
        float hairs = mix(0.3 + 0.55 * speck(floor(grid)), 0.58, blur);
        diffuseColor.rgb = mix(under, diffuseColor.rgb, hairs);`,
      );
  };
}

function makeGlasses(): Group {
  const glasses = new Group();
  const rim = new MeshStandardMaterial({ color: '#20262a', roughness: 0.4 });
  const glass = new MeshStandardMaterial({
    color: '#cfeaf2',
    transparent: true,
    opacity: 0.28,
    roughness: 0.05,
    depthWrite: false,
  });
  const bar = (long: number) => new CylinderGeometry(0.0025, 0.0025, long, 8);
  for (const side of [-1, 1]) {
    const ring = new Mesh(new TorusGeometry(0.026, 0.003, 8, 28), rim);
    const lens = new Mesh(new CylinderGeometry(0.026, 0.026, 0.002, 28), glass);
    lens.rotation.x = Math.PI / 2;
    const temple = new Mesh(bar(0.1), rim);
    temple.rotation.x = Math.PI / 2;
    ring.position.x = lens.position.x = side * EYE_SPREAD;
    temple.position.set(side * (EYE_SPREAD + 0.031), 0.004, -0.05);
    glasses.add(ring, lens, temple);
  }
  const bridge = new Mesh(bar(0.02), rim);
  bridge.rotation.z = Math.PI / 2;
  glasses.add(bridge);
  return glasses;
}

/** Quien juega: un esqueleto que anda, corre, salta y se sienta con lo que lleve puesto. */
export class Figure {
  /** Mira hacia −Z, como todo en el juego. */
  readonly object = new Group();
  private readonly root: Object3D;
  private readonly skeleton: Skeleton;
  private readonly mixer: AnimationMixer;
  private readonly actions: Readonly<Record<'idle' | 'walk' | 'run', AnimationAction>>;
  private readonly bone: (name: string) => Object3D;
  private readonly head: Object3D;
  /** Lo que se dobla. Los pies no cuelgan de la pierna: hay que llevarlos con ella. */
  private readonly bent: readonly Object3D[];
  private readonly before = new Map<Object3D, { at: Vector3; turn: Quaternion }>();
  private worn: Mesh[] = [];

  constructor(private readonly wardrobe: Wardrobe) {
    this.root = wardrobe.root.clone();
    this.object.add(this.root);
    this.root.rotation.y += Math.PI;
    this.bone = (name) => this.root.getObjectByName(name)!;
    const bones = wardrobe.bones.map((name) => this.bone(name) as Bone);
    this.skeleton = new Skeleton(bones, [...wardrobe.inverses]);
    this.mixer = new AnimationMixer(this.root);
    const actionOf = (name: string) => {
      const action = this.mixer.clipAction(wardrobe.clips.find((clip) => clip.name === name)!);
      return action.play();
    };
    this.actions = { idle: actionOf('Idle_Neutral'), walk: actionOf('Walk'), run: actionOf('Run') };
    this.head = this.bone('Head');
    this.bent = ['UpperLeg', 'LowerLeg', 'Foot', 'UpperArm', 'LowerArm'].flatMap((name) => [
      this.bone(`${name}L`),
      this.bone(`${name}R`),
    ]);
  }

  dress({ body, pieces, colors, glasses }: Look): void {
    this.undress();
    const put = (slot: Slot) => {
      const parts = this.wardrobe.partsOf(slot, pieces);
      const cloth = clothOf(parts);
      const dyed = DYED[`${body}_${pieces.head}`] ?? [];
      const tintOf = (material: string): Tint | null => {
        if (material.startsWith('Skin')) return 'skin';
        if (slot !== 'head') return material === cloth ? slot : null;
        return HAIR.test(material) || dyed.includes(material) ? 'hair' : null;
      };
      for (const { geometry, material, color, metalness, roughness } of parts) {
        const tint = tintOf(material);
        const chosen = tint && colors[tint];
        const look = new MeshStandardMaterial({
          color: chosen ?? color,
          metalness,
          roughness,
          side: DoubleSide,
        });
        if (material === STUBBLE) {
          const skin = parts.find((part) => part.material === 'Skin')!.color;
          crop(look, colors.skin ? new Color(colors.skin) : skin);
        }
        const mesh = new SkinnedMesh(geometry, look);
        // La caja del modelo en reposo no vale para saber si se ve.
        mesh.frustumCulled = false;
        mesh.bind(this.skeleton, new Matrix4());
        this.object.add(mesh);
        this.worn.push(mesh);
      }
    };
    SLOTS.forEach(put);
    if (!glasses || pieces.head === 'Spacesuit') return;
    const pair = makeGlasses();
    const inverse = this.wardrobe.inverses[this.wardrobe.bones.indexOf('Head')]!;
    pair.applyMatrix4(matrix.makeTranslation(EYES).premultiply(inverse));
    this.head.add(pair);
    pair.traverse((object) => {
      if (object instanceof Mesh) this.worn.push(object);
    });
  }

  /** A esos m/s, en esa vuelta del ciclo de dos pasos, y con las articulaciones así de dobladas. */
  pose(delta: number, cycle: number, speed: number, posture: Posture = STANDING): void {
    for (const [bone, { at, turn: old }] of this.before) {
      bone.position.copy(at);
      bone.quaternion.copy(old);
    }
    this.before.clear();
    const { idle, walk, run } = this.actions;
    const gait = gaitAt(speed);
    const at = (action: AnimationAction, turns: number) => {
      action.time = (turns - Math.floor(turns)) * action.getClip().duration;
    };
    at(walk, cycle);
    at(run, cycle + RUN_AHEAD);
    at(idle, idle.time / idle.getClip().duration + delta / idle.getClip().duration);
    idle.setEffectiveWeight(gait.idle);
    walk.setEffectiveWeight(gait.walk);
    run.setEffectiveWeight(gait.run);
    this.mixer.update(0);
    this.bend(posture);
  }

  dispose(): void {
    this.undress();
    this.mixer.stopAllAction();
    this.skeleton.dispose();
  }

  get body() {
    return this.wardrobe.body;
  }

  /** m del suelo a la cadera, tal como está ahora. */
  get hips(): number {
    this.object.updateWorldMatrix(true, true);
    const at = this.bone('UpperLegL').getWorldPosition(new Vector3());
    return this.object.worldToLocal(at).y;
  }

  private undress(): void {
    for (const mesh of this.worn) {
      mesh.removeFromParent();
      (mesh.material as MeshStandardMaterial).dispose();
    }
    this.worn = [];
  }

  private bend({ thighs, knees, arms, elbows }: Posture): void {
    if (![...thighs, ...knees, ...arms, elbows].some((angle) => Math.abs(angle) > 1e-3)) return;
    for (const bone of this.bent)
      this.before.set(bone, { at: bone.position.clone(), turn: bone.quaternion.clone() });
    this.object.updateWorldMatrix(true, true);
    for (const [i, side] of (['L', 'R'] as const).entries()) {
      const [shin, foot] = [this.bone(`LowerLeg${side}`), this.bone(`Foot${side}`)];
      const onShin = shin.matrixWorld.clone().invert().multiply(foot.matrixWorld);
      this.swing(this.bone(`UpperLeg${side}`), -thighs[i]!);
      this.swing(shin, knees[i]!);
      foot.parent!.updateWorldMatrix(true, false);
      matrix.copy(foot.parent!.matrixWorld).invert().multiply(shin.matrixWorld).multiply(onShin);
      matrix.decompose(foot.position, foot.quaternion, foot.scale);
      this.swing(this.bone(`UpperArm${side}`), -arms[i]!);
      this.swing(this.bone(`LowerArm${side}`), -elbows);
    }
  }

  /** Gira un hueso, y lo que cuelga de él, alrededor del eje que va de lado a lado del cuerpo. */
  private swing(bone: Object3D, angle: number): void {
    // Del cuerpo al padre del hueso, sin la escala.
    this.root.getWorldQuaternion(frame).invert();
    const parent = bone.parent!.getWorldQuaternion(new Quaternion()).premultiply(frame);
    turn.setFromAxisAngle(SIDEWAYS, angle).multiply(parent).premultiply(parent.invert());
    bone.quaternion.premultiply(turn);
    bone.updateWorldMatrix(false, true);
  }
}
