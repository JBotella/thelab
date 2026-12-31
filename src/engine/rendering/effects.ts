import {
  Color,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Vector3,
  type Camera,
} from 'three';

/** Lo que se dibuja de una vez, como mucho: si hay más, se queda sin lo más lejano. */
export const MOST_SPRITES = 1400;

const KINDS = { puff: 0, flame: 1, jet: 2, streak: 3 } as const;
type Kind = keyof typeof KINDS;

/** Cómo se ve una bocanada o una llama. */
export interface Look {
  /** Del humo, o el de la parte media de la llama. */
  readonly color: Color;
  readonly opacity?: number;
  /** Lo que luce por sí misma: 0, humo; 1, fuego. */
  readonly glow?: number;
  /** De 0 a 1, lo deshecha que está; en una llama, lo revuelta que va. */
  readonly worn?: number;
  /** Para que no haya dos iguales. */
  readonly seed?: number;
}

const FLOATS = 16;
const SIDE = 128;

/**
 * Ruido suave que se repite por los bordes: cuatro capas, cada una el doble de fina. `least`: lo más
 * oscuro que llega a ser.
 */
export function createNoise(least = 0): DataTexture {
  const value = (x: number, y: number, cells: number) => {
    const at = (i: number, j: number) => {
      const [a, b] = [((i % cells) + cells) % cells, ((j % cells) + cells) % cells];
      const n = Math.sin(a * 127.1 + b * 311.7 + cells * 74.7) * 43758.5453;
      return n - Math.floor(n);
    };
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const [u, v] = [smooth(x - i), smooth(y - j)];
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;
    return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v);
  };
  const data = new Uint8Array(SIDE * SIDE * 4);
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) {
      let sum = 0;
      for (const [cells, share] of [
        [4, 0.5],
        [8, 0.27],
        [16, 0.15],
        [32, 0.08],
      ] as const)
        sum += value((x / SIDE) * cells, (y / SIDE) * cells, cells) * share;
      data.fill(
        Math.round((least + (1 - least) * sum) * 255),
        (y * SIDE + x) * 4,
        (y * SIDE + x) * 4 + 4,
      );
    }
  const texture = new DataTexture(data, SIDE, SIDE);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const VERTEX_HEAD = /* glsl */ `
attribute vec4 fxAt;
attribute vec4 fxAxis;
attribute vec4 fxPaint;
attribute vec4 fxLook;
varying vec2 vFxUv;
varying vec4 vFxPaint;
varying vec4 vFxLook;
varying float vFxKind;
varying vec3 vFxLit;
#include <lights_pars_begin>
`;

/**
 * Las luces se cuentan en las cuatro esquinas y no en cada punto: son tantas, y una bola de fuego
 * tiene tantas capas, que por punto se llevaba un tercio de los fotogramas.
 */
const VERTEX_LIGHT = /* glsl */ `
vec3 fxNormal = normalize( vec3( ( fxAxis.w < 0.5 ? turned : position.xy ) * 0.75, 0.75 ) );
vec3 fxEye = - mvPosition.xyz;
vFxLit = getAmbientLightIrradiance( ambientLightColor );
IncidentLight fxRay;
#if ( NUM_HEMI_LIGHTS > 0 )
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
    vFxLit += getHemisphereLightIrradiance( hemisphereLights[ i ], fxNormal );
  }
  #pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 )
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
    getDirectionalLightInfo( directionalLights[ i ], fxRay );
    vFxLit += saturate( dot( fxNormal, fxRay.direction ) ) * fxRay.color;
  }
  #pragma unroll_loop_end
#endif
#if ( NUM_POINT_LIGHTS > 0 )
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
    getPointLightInfo( pointLights[ i ], - fxEye, fxRay );
    vFxLit += saturate( dot( fxNormal, fxRay.direction ) ) * fxRay.color;
  }
  #pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 )
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
    getSpotLightInfo( spotLights[ i ], - fxEye, fxRay );
    vFxLit += saturate( dot( fxNormal, fxRay.direction ) ) * fxRay.color;
  }
  #pragma unroll_loop_end
#endif
`;

/** Una bocanada mira siempre a la cámara; una llama gira alrededor de su eje para mirarla. */
const VERTEX_PLACE = /* glsl */ `
vFxUv = position.xy;
vFxPaint = fxPaint;
vFxLook = fxLook;
vFxKind = fxAxis.w;
vec4 mvPosition = viewMatrix * vec4( fxAt.xyz, 1.0 );
vec2 turned = position.xy;
if ( fxAxis.w < 0.5 ) {
  float roll = fxLook.x * 6.2832;
  mat2 turn = mat2( cos( roll ), sin( roll ), - sin( roll ), cos( roll ) );
  turned = turn * position.xy;
  mvPosition.xy += turned * fxAt.w;
} else {
  vec3 along = ( viewMatrix * vec4( fxAxis.xyz, 0.0 ) ).xyz;
  vec3 across = cross( along, mvPosition.xyz + along * 0.5 );
  across /= max( length( across ), 1e-6 );
  mvPosition.xyz += along * ( position.y * 0.5 + 0.5 ) + across * position.x * fxAt.w;
}
gl_Position = projectionMatrix * mvPosition;
if ( fxAxis.w < 1.5 ) {
  // Como si abultara hacia quien mira: si no, el suelo la cortaría en rayas.
  float ahead = min( fxAt.w * 0.6, - mvPosition.z * 0.4 );
  vec4 nearer = projectionMatrix * vec4( mvPosition.xy, mvPosition.z + ahead, 1.0 );
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
}
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D fxNoise;
uniform float fxTime;
varying vec2 vFxUv;
varying vec4 vFxPaint;
varying vec4 vFxLook;
varying float vFxKind;
varying vec3 vFxLit;
float fxTell( vec2 p ) { return texture2D( fxNoise, p ).r; }
`;

const FRAGMENT_SHAPE = /* glsl */ `
float fxSeed = vFxLook.x;
float fxWorn = vFxLook.y;
float fxGlow = vFxLook.z;
vec2 fxP = vFxUv;
float fxDense = 0.0;
float fxHeat = 0.0;
if ( vFxKind < 0.5 ) {
  float far = length( fxP );
  vec2 q = fxP * 0.33 + vec2( fxSeed * 7.13, fxSeed * 3.71 );
  float n = fxTell( q + vec2( 0.0, fxTime * 0.03 ) );
  n = mix( n, fxTell( q * 2.3 - fxTime * 0.05 + n * 0.12 ), 0.4 );
  float body = ( 1.0 - far ) * 1.7 + ( n - 0.5 ) * 2.4 * ( 0.35 + far ) - fxWorn * 0.75;
  fxDense = smoothstep( 0.0, 0.85, body ) * smoothstep( 1.0, 0.75, far );
  fxHeat = clamp( body * 0.75 + ( n - 0.5 ) * 0.9, 0.0, 1.0 );
} else if ( vFxKind < 1.5 ) {
  // Una lengua: ancha abajo, y arriba la deshace el aire que sube.
  float y = fxP.y * 0.5 + 0.5;
  float n = fxTell( vec2( fxP.x * 0.22 + fxSeed * 5.3, y * 0.42 - fxTime * 0.85 ) );
  float sway = ( fxTell( vec2( fxSeed * 3.1, y * 0.25 - fxTime * 0.45 ) ) - 0.5 ) * 1.5;
  float x = fxP.x + sway * y * fxWorn;
  float wide = 0.72 * smoothstep( - 0.06, 0.2, y ) * pow( 1.0 - y, 0.75 );
  float body = ( wide - abs( x ) ) * 2.1 + ( n - 0.5 ) * fxWorn * ( 0.5 + y * 2.2 );
  fxDense = smoothstep( 0.0, 0.55, body ) * smoothstep( 1.0, 0.8, y ) * smoothstep( 1.0, 0.85, abs( fxP.x ) );
  fxHeat = clamp( body * 1.05 - y * 0.25, 0.0, 1.0 );
} else if ( vFxKind < 2.5 ) {
  // Un chorro: sale recto y deprisa, y se abre y se apaga lejos de la boca.
  float y = fxP.y * 0.5 + 0.5;
  float n = fxTell( vec2( fxP.x * 0.3 + fxSeed * 5.3, y * 0.7 - fxTime * 3.1 ) );
  float wide = mix( 0.5, 0.85, smoothstep( 0.0, 0.35, y ) ) * pow( 1.0 - y, 0.55 );
  float body = ( wide - abs( fxP.x ) ) * 2.0 + ( n - 0.5 ) * fxWorn * ( 0.3 + y * 2.4 );
  fxDense = smoothstep( 0.0, 0.6, body ) * smoothstep( 1.0, 0.6, y ) * smoothstep( 0.0, 0.015, y );
  fxHeat = clamp( body * ( 1.25 - y ), 0.0, 1.0 );
} else {
  fxDense = pow( max( 0.0, 1.0 - abs( fxP.x ) ), 1.5 ) * smoothstep( - 1.0, 0.6, fxP.y ) * smoothstep( 1.0, 0.8, fxP.y );
  fxHeat = fxDense;
}
diffuseColor = vec4( vFxPaint.rgb * ( 1.0 - fxGlow ), fxDense * vFxPaint.a );
if ( diffuseColor.a < 0.003 ) discard;
// Donde más arde, hacia el blanco; en los bordes, el color se queda con lo que más tiene.
vec3 fxFire = pow( max( vFxPaint.rgb, vec3( 0.004 ) ), vec3( mix( 1.25, 0.3, fxHeat * fxHeat ) ) );
fxFire = mix( fxFire, vec3( 1.0, 0.86, 0.62 ), pow( fxHeat, 3.0 ) * 0.55 );
vec3 fxLight = fxFire * ( 0.4 + 0.6 * fxHeat ) * fxGlow * diffuseColor.a;
`;

/** Ya no cuenta para la luz, pero lo demás del sombreador la espera. */
const FRAGMENT_NORMAL = 'vec3 normal = vec3( 0.0, 0.0, 1.0 );';

/** Los bultos del humo se notan un poco, aunque la luz venga ya contada. */
const FRAGMENT_LIGHT = /* glsl */ `
reflectedLight.directDiffuse = vFxLit * BRDF_Lambert( diffuseColor.rgb )
  * ( 0.75 + 0.5 * fxTell( fxP * 0.6 + fxSeed ) );
`;

/** El humo tapa lo de detrás; el fuego, en parte, y además se suma: si solo se sumara, sería todo blanco. */
const FRAGMENT_BLEND = /* glsl */ `
gl_FragColor.rgb = gl_FragColor.rgb * gl_FragColor.a + sRGBTransferOETF( vec4( fxLight, 1.0 ) ).rgb;
gl_FragColor.a *= 1.0 - fxGlow * 0.25;
`;

/**
 * Humo, vapor y fuego de todo el laboratorio, en una sola llamada de dibujo. Cada vista añade en
 * cada fotograma lo suyo, y al dibujar se ordena de lejos a cerca y se vacía.
 */
export class Effects {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshLambertMaterial>;
  private readonly given = new Float32Array(MOST_SPRITES * FLOATS);
  private readonly sorted: InstancedBufferAttribute[];
  private readonly order: { index: number; away: number }[] = [];
  private readonly time = { value: 0 };
  private count = 0;

  constructor() {
    const plane = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    for (const name of ['position', 'normal', 'uv'] as const)
      geometry.setAttribute(name, plane.getAttribute(name));
    this.sorted = ['fxAt', 'fxAxis', 'fxPaint', 'fxLook'].map((name) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(MOST_SPRITES * 4), 4);
      attribute.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, attribute);
      return attribute;
    });
    geometry.instanceCount = 0;
    const material = new MeshLambertMaterial({
      transparent: true,
      depthWrite: false,
      // Al girar una llama para mirar a la cámara puede quedar del revés.
      side: DoubleSide,
    });
    material.premultipliedAlpha = true;
    const noise = createNoise();
    const before = material.onBeforeCompile.bind(material);
    material.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      shader.uniforms.fxNoise = { value: noise };
      shader.uniforms.fxTime = this.time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>${VERTEX_HEAD}`)
        .replace('#include <project_vertex>', VERTEX_PLACE + VERTEX_LIGHT);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>${FRAGMENT_HEAD}`)
        .replace('#include <map_fragment>', FRAGMENT_SHAPE)
        .replace('#include <normal_fragment_begin>', FRAGMENT_NORMAL)
        .replace('#include <normal_fragment_maps>', '')
        .replace('#include <lights_fragment_begin>', FRAGMENT_LIGHT)
        .replace('#include <lights_fragment_maps>', '')
        .replace('#include <lights_fragment_end>', '')
        .replace('#include <premultiplied_alpha_fragment>', FRAGMENT_BLEND);
    };
    material.customProgramCacheKey = () => 'effects';
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    // Después de lo demás que se transparenta.
    this.mesh.renderOrder = 5;
  }

  private add(kind: Kind, at: Vector3, axis: Vector3 | null, radius: number, look: Look): void {
    const { color, opacity = 1, glow = 0, worn = 0, seed = 0 } = look;
    if (this.count === MOST_SPRITES || opacity <= 0.003 || radius <= 0) return;
    const { given } = this;
    const i = this.count++ * FLOATS;
    given[i] = at.x;
    given[i + 1] = at.y;
    given[i + 2] = at.z;
    given[i + 3] = radius;
    given[i + 4] = axis?.x ?? 0;
    given[i + 5] = axis?.y ?? 0;
    given[i + 6] = axis?.z ?? 0;
    given[i + 7] = KINDS[kind];
    given[i + 8] = color.r;
    given[i + 9] = color.g;
    given[i + 10] = color.b;
    given[i + 11] = Math.min(1, opacity);
    given[i + 12] = seed;
    given[i + 13] = worn;
    given[i + 14] = glow;
  }

  /** Una bocanada redonda, de humo, de vapor o de fuego. */
  puff(at: Vector3, radius: number, look: Look): void {
    this.add('puff', at, null, radius, look);
  }

  /** Una lengua de fuego desde `at`, hasta donde llega `axis`. */
  flame(at: Vector3, axis: Vector3, radius: number, look: Look): void {
    this.add('flame', at, axis, radius, { glow: 1, worn: 1, ...look });
  }

  /** Un chorro de fuego a presión. */
  jet(at: Vector3, axis: Vector3, radius: number, look: Look): void {
    this.add('jet', at, axis, radius, { glow: 1, worn: 0.6, ...look });
  }

  /** Una chispa, estirada por lo que corre. */
  streak(at: Vector3, axis: Vector3, radius: number, look: Look): void {
    this.add('streak', at, axis, radius, { glow: 1, ...look });
  }

  /** Lo pone todo en la gráfica, de lejos a cerca, y se queda vacío para el siguiente fotograma. */
  flush(camera: Camera, seconds: number): void {
    this.time.value = seconds % 1000;
    const { given, order, sorted, count } = this;
    const { x, y, z } = camera.position;
    order.length = 0;
    for (let index = 0; index < count; index++) {
      const i = index * FLOATS;
      order.push({
        index,
        away:
          (given[i]! + given[i + 4]! / 2 - x) ** 2 +
          (given[i + 1]! + given[i + 5]! / 2 - y) ** 2 +
          (given[i + 2]! + given[i + 6]! / 2 - z) ** 2,
      });
    }
    order.sort((a, b) => b.away - a.away);
    order.forEach(({ index }, place) => {
      sorted.forEach(({ array }, part) => {
        const from = index * FLOATS + part * 4;
        for (let k = 0; k < 4; k++) array[place * 4 + k] = given[from + k]!;
      });
    });
    for (const attribute of sorted) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * 4);
      attribute.needsUpdate = count > 0;
    }
    this.mesh.geometry.instanceCount = count;
    this.mesh.visible = count > 0;
    this.count = 0;
  }

  get pending(): number {
    return this.count;
  }
}

/** Los de la partida: las vistas escriben aquí y `EffectsView` los dibuja. */
export const effects = new Effects();
