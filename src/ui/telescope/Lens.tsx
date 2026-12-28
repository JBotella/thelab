import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  HalfFloatType,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
} from 'three';
import { useRig } from '@/state/rigStore';
import { useTelescope } from '@/state/telescopeStore';
import { opticsOf, SKIES, TUBES } from '@/systems/astronomy/optics';
import { ARCSECOND, isGlobe } from '@/systems/astronomy/telescope';
import { LENS_FRAGMENT, LENS_VERTEX } from './shaders';

/** mm de pupila de salida por debajo de los que un planeta ya se ve más oscuro. */
const BRIGHT = 0.8;
/** Color que distingue el ojo en lo débil: casi ninguno. */
const NIGHT_COLOR = 0.15;

const setterOf = (material: ShaderMaterial) => (name: string, value: number) => {
  material.uniforms[name]!.value = value;
};

/** Pasa lo dibujado por la óptica elegida: nitidez, luz, bordes de color y hacia dónde queda. */
export function Lens() {
  const { image, scene, camera, material } = useMemo(() => {
    const image = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    const material = new ShaderMaterial({
      vertexShader: LENS_VERTEX,
      fragmentShader: LENS_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        image: { value: image.texture },
        flip: { value: new Vector2(1, 1) },
        blur: { value: 0 },
        violet: { value: 0 },
        fringe: { value: 0 },
        shake: { value: 0 },
        gain: { value: 1 },
        tint: { value: 1 },
        glow: { value: 0 },
        time: { value: 0 },
      },
    });
    const scene = new Scene();
    const sheet = new Mesh(new PlaneGeometry(2, 2), material);
    sheet.frustumCulled = false;
    scene.add(sheet);
    return { image, scene, camera: new OrthographicCamera(-1, 1, 1, -1, -1, 1), material };
  }, []);
  useEffect(
    () => () => {
      image.dispose();
      material.dispose();
    },
    [image, material],
  );
  const size = useMemo(() => new Vector2(), []);
  // Con prioridad, dibujar queda a su cargo.
  useFrame(({ gl, scene: seen, camera: eye, clock }) => {
    const { rig } = useRig.getState();
    const { target, close } = useTelescope.getState();
    if (close) {
      gl.render(seen, eye);
      return;
    }
    gl.getDrawingBufferSize(size);
    if (image.width !== size.x || image.height !== size.y) image.setSize(size.x, size.y);
    const optics = opticsOf(rig);
    // De segundos de arco a partes de la imagen.
    const part = ARCSECOND / (2 * optics.field);
    const set = setterOf(material);
    material.uniforms.flip!.value.set(...TUBES[rig.tube].flip);
    set('blur', (optics.blur * part) / 2.355);
    set('violet', optics.violet * part);
    set('fringe', optics.fringe);
    set('shake', (optics.blur - optics.finest) * part * 0.25);
    set('time', clock.elapsedTime);
    const isFaint = Boolean(target.far);
    const planet = isGlobe(target.name) ? Math.min((optics.pupil / BRIGHT) ** 0.9, 1) : 1;
    set(
      'gain',
      isFaint
        ? Math.min(Math.sqrt(optics.surface) * 1.5, 1) * SKIES[rig.sky]!.clear
        : Math.max(planet, 0.1),
    );
    set('tint', isFaint ? NIGHT_COLOR : 1);
    set('glow', target.name === 'Sol' ? 0 : SKIES[rig.sky]!.glow * Math.min(optics.surface * 2, 1));
    gl.setRenderTarget(image);
    gl.render(seen, eye);
    gl.setRenderTarget(null);
    gl.render(scene, camera);
  }, 1);
  return null;
}
