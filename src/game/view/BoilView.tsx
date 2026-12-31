import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MeshLambertMaterial, Object3D, type InstancedMesh } from 'three';
import { depthAt, profileHeight, radiusAt } from '@/core/shell';
import { interiorOf } from '@/entities/interior';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { getMaterial } from '@/materials/catalog';
import { boilOf } from '@/systems/chemistry/boil';
import { FollowPiece } from './FollowPiece';

/** Las que suben, las que revientan arriba, las gotas que saltan y las pequeñas de antes de hervir. */
const RISING = 64;
const DOMES = 18;
const DROPS = 12;
const SMALL = 34;
/** Puntos del fondo de los que salen casi todas, en fila. */
const SITES = 9;
const GRAVITY = 9.81;
const TURN = Math.PI * 2;
/** Entre el líquido y el vidrio. */
const ORDER = -0.5;
const holder = new Object3D();

const scatter = (i: number, seed: number) =>
  Math.abs((Math.sin(i * 127.1 + seed * 311.7) * 43758.5453) % 1);

/**
 * Una burbuja es casi todo borde y un brillo. El líquido la taparía, porque se dibuja entero: se
 * trae hacia quien mira lo que mide el recipiente, si su pared deja ver.
 */
function createBubbles(shift: number): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    color: '#f3fbff',
    transparent: true,
    depthWrite: false,
  });
  const before = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.uniforms.shift = { value: shift };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float shift;')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
        vec4 nearer = projectionMatrix * vec4( mvPosition.xy, min( mvPosition.z + shift, mvPosition.z * 0.3 ), 1.0 );
        gl_Position.z = nearer.z / nearer.w * gl_Position.w;`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      /* glsl */ `#include <normal_fragment_begin>
      float rim = 1.0 - abs( dot( normal, normalize( vViewPosition ) ) );
      float shine = pow( max( dot( normal, normalize( vec3( - 0.45, 0.7, 0.55 ) ) ), 0.0 ), 18.0 );
      diffuseColor.a *= clamp( 0.1 + pow( rim, 1.7 ) * 0.85 + shine * 0.8, 0.0, 1.0 );`,
    );
  };
  material.customProgramCacheKey = () => 'bubbles';
  return material;
}

/** Lo que se mueve dentro de un líquido que hierve, o que está a punto. */
export function BoilView({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const ref = useRef<InstancedMesh>(null);
  const { bottom, profile } = useMemo(() => interiorOf(entity)!, [entity]);
  const tall = profileHeight(profile);
  const widest = Math.max(...profile.map(([radius]) => radius));
  const isClear = getMaterial(entity.materialId).visual.opacity !== undefined;
  const material = useMemo(() => createBubbles(isClear ? widest * 2 : 0), [isClear, widest]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    const mixture = runtime.mixtureOf(entity);
    if (!mesh || !mixture) return;
    const { rolling, simmer } = boilOf(mixture, runtime.sizzleOf(entity.id));
    mesh.visible = rolling > 0.02 || simmer > 0.02;
    if (!mesh.visible) return;
    const depth = depthAt(profile, mixture.level);
    const time = clock.elapsedTime;
    const base = profile[0]![0];
    const top = radiusAt(profile, depth);
    let used = 0;
    /** Dentro siempre de la pared, aunque el recipiente se estreche. */
    const put = (away: number, angle: number, y: number, size: number, flat = 1) => {
      const room = radiusAt(profile, Math.min(Math.max(y, 0), tall)) * 0.97 - size;
      const reach = Math.max(0, Math.min(away, room));
      holder.position.set(Math.cos(angle) * reach, bottom + y, Math.sin(angle) * reach);
      holder.scale.set(size, size * flat, size);
      holder.updateMatrix();
      mesh.setMatrixAt(used++, holder.matrix);
    };

    // Suben en columnas, creciendo, y zigzaguean más cuanto más alto.
    const lasts = Math.max(0.4, depth / (0.18 + 0.16 * rolling));
    for (let i = 0; i < Math.ceil(rolling * RISING); i++) {
      const turns = time / (lasts * (0.8 + scatter(i, 1) * 0.5)) + scatter(i, 2);
      const age = turns % 1;
      const round = Math.floor(turns);
      // Unas pocas nacen en cualquier parte: así las columnas no parecen de adorno.
      const site = i % 5 === 0 ? i + round * 17 : i % SITES;
      const size =
        base * (0.03 + (0.03 + 0.075 * scatter(i, round * 0.13)) * age) * (0.6 + rolling * 0.6);
      const sway = Math.sin(time * (5 + scatter(i, 4) * 4) + i) * base * 0.09 * age;
      const away = Math.sqrt(scatter(site, 5)) * base * 0.85 + sway;
      const angle = scatter(site, 6) * TURN + (scatter(i, round * 0.31) - 0.5) * age * 1.3;
      put(away, angle, size + (depth - size * 1.6) * age ** 1.25, size, 1 - 0.3 * age);
    }
    // Arriba se hinchan, y revientan.
    for (let i = 0; i < Math.ceil(rolling * DOMES); i++) {
      const turns = time * (2.2 + scatter(i, 7) * 2) + scatter(i, 8);
      const [age, round] = [turns % 1, Math.floor(turns)];
      const size = top * (0.05 + 0.11 * scatter(i, round * 0.17)) * (0.4 + 0.6 * Math.sqrt(age));
      const away = Math.sqrt(scatter(i, round * 0.23)) * top;
      if (age < 0.9) put(away, scatter(i, round * 0.29) * TURN, depth + size * 0.12, size, 0.75);
    }
    // Y salpican un poco.
    for (let i = 0; i < Math.floor(rolling * DROPS); i++) {
      const throws = Math.sqrt(2 * GRAVITY * tall * 0.16 * (0.3 + scatter(i, 9)));
      const flies = (2 * throws) / GRAVITY;
      const turns = time / (flies * 1.6) + scatter(i, 10);
      const [t, round] = [(turns % 1) * flies * 1.6, Math.floor(turns)];
      if (t > flies) continue;
      const away = Math.sqrt(scatter(i, round * 0.19)) * top * 0.8;
      const y = depth + throws * t - (GRAVITY * t * t) / 2;
      put(away, scatter(i, round * 0.37) * TURN, y, top * 0.014 * (0.7 + scatter(i, 11)));
    }
    // Antes: crecen pegadas al fondo, se sueltan y se deshacen por el camino, porque arriba está más frío.
    const reaches = 0.25 + 0.6 * simmer + rolling;
    for (let i = 0; i < Math.ceil(simmer * SMALL); i++) {
      const turns = time / (3 + scatter(i, 12) * 3) + scatter(i, 13);
      const [age, round] = [turns % 1, Math.floor(turns)];
      const full = base * (0.012 + 0.02 * scatter(i, 14));
      const away = Math.sqrt(scatter(i, round * 0.41)) * base * 0.95;
      const angle = scatter(i, round * 0.43) * TURN;
      const loose = Math.max(0, (age - 0.75) / 0.25);
      const size = full * Math.min(1, age * 2) * (1 - loose * 0.75);
      put(away, angle, size + loose * Math.min(1, reaches) * (depth - size * 2), size);
    }
    mesh.count = used;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <instancedMesh
        ref={ref}
        args={[undefined, material, RISING + DOMES + DROPS + SMALL]}
        visible={false}
        frustumCulled={false}
        renderOrder={ORDER}
      >
        <sphereGeometry args={[1, 14, 10]} />
      </instancedMesh>
    </FollowPiece>
  );
}
