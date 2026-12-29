import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  type Group,
  Matrix4,
  type Mesh,
  type ShaderMaterial,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
  Vector4,
} from 'three';
import { add, cross, dot, scale, type Vec3 } from '@/core/math';
import { pointsOf, starColor, starsOf, type SkyPoint } from '@/game/view/skyData';
import { usePlanetarium } from '@/state/planetariumStore';
import { useRig } from '@/state/rigStore';
import { fieldNow, flipNow, useTelescope } from '@/state/telescopeStore';
import { altitudeOf, horizonAt, moonShade, sunAt } from '@/systems/astronomy/ephemeris';
import { opticsOf } from '@/systems/astronomy/optics';
import plutoStars from '@/systems/astronomy/plutoStars.json';
import { MOON_COUNT, moonsOf } from '@/systems/astronomy/moons';
import { photosOf } from '@/systems/astronomy/photos';
import { type SkyData } from '@/systems/astronomy/skyCatalog';
import {
  ARCSECOND,
  axesOf,
  companionAt,
  compassAt,
  DOUBLES,
  frameAt,
  GLOBE_NAMES,
  GLOBES,
  inView,
  planeAt,
  PLUTO_MAGNITUDE,
  sightOf,
  wayFrom,
  type GlobeName,
  type ViewFrame,
} from '@/systems/astronomy/telescope';
import { Lens } from './Lens';
import {
  GLOBE_FRAGMENT,
  GLOBE_VERTEX,
  PHOTO_FRAGMENT,
  PHOTO_VERTEX,
  RING_FRAGMENT,
  RING_VERTEX,
  STARS_FRAGMENT,
  STARS_VERTEX,
} from './shaders';

/** Un nombre dentro del ocular, en partes del campo. */
export interface EyepieceLabel {
  readonly name: string;
  readonly x: number;
  readonly y: number;
}

/** Lo que se mira en este fotograma. */
interface View {
  readonly frame: ViewFrame;
  readonly field: number;
  readonly days: number;
  /** Magnitud de lo más débil que se ve. */
  readonly faintest: number;
  /** Claridad del cielo: de día no se ve casi nada. */
  readonly day: number;
}

/** Lo que puede dar sombra a un astro: las lunas de un planeta, o el planeta a su luna. */
const noShades = () => Array.from({ length: 6 }, () => new Vector4(0, 0, 0, 0));
/** Radios de su planeta a los que está la luna más lejana que se dibuja. */
const FARTHEST_MOON = 62;

function useImage(file: string | null): Texture {
  const texture = useMemo(() => {
    if (!file) return new Texture();
    const made = new TextureLoader().load(file);
    made.colorSpace = SRGBColorSpace;
    made.anisotropy = 8;
    return made;
  }, [file]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

export function viewNow(): View {
  const { target, offset, close } = useTelescope.getState();
  const { mine, rig } = useRig.getState();
  const { days, place, air } = usePlanetarium.getState();
  const horizon = horizonAt(days, place.latitude, place.longitude);
  const height = altitudeOf(sunAt(days), horizon);
  return {
    frame: frameAt(wayFrom(target.name, target.way, days, place), horizon.zenith, offset),
    field: fieldNow(),
    faintest: mine ? opticsOf(rig).faintest : Infinity,
    days,
    // Con el filtro del Sol no pasa la luz del cielo; de cerca, es el espacio.
    day: air && !close && target.name !== 'Sol' ? Math.min(Math.max((height + 12) / 18, 0), 1) : 0,
  };
}

const basis = new Matrix4();
const col = (v: Vec3) => new Vector3(...v);

/** Un astro con sus fases, sus lunas y sus sombras. `order`: por orden de cercanía. */
function GlobeDisk({ name, view }: { name: GlobeName; view: RefObject<View | null> }) {
  const { map: file, flat } = GLOBES[name];
  const map = useImage(`./planetas/${file}.jpg`);
  const heights = useImage(name === 'Luna' ? './planetas/luna-relieve.jpg' : null);
  const isRocky = name === 'Luna' || name === 'Mercurio' || name === 'Marte' || name === 'Plutón';
  const uniforms = useMemo(
    () => ({
      map: { value: map },
      heights: { value: heights },
      mapped: { value: 1 },
      color: { value: new Color(1, 1, 1) },
      gain: {
        value: name === 'Luna' ? 1.35 : name === 'Venus' ? 1.7 : name === 'Plutón' ? 1 : 1.25,
      },
      flat_: { value: flat },
      relief: { value: name === 'Luna' ? 0.017 : 0 },
      sun: { value: new Vector3() },
      sunView: { value: new Vector3() },
      isSun: { value: name === 'Sol' ? 1 : 0 },
      rocky: { value: isRocky ? 1 : 0 },
      others: { value: noShades() },
      ringed: { value: name === 'Saturno' ? 1 : 0 },
      offset: { value: new Vector3() },
      umbra: { value: 0 },
      penumbra: { value: 0 },
      sky: { value: new Color(0, 0, 0) },
    }),
    [map, heights, name, flat, isRocky],
  );
  const group = useRef<Group>(null);
  const body = useRef<Mesh>(null);
  const rings = useRef<Mesh>(null);
  const moons = useRef<Group>(null);
  useFrame(({ size: { height: pixels }, clock }) => {
    const { current } = group;
    if (!current || !body.current || !view.current) return;
    if (useTelescope.getState().close) {
      current.visible = name === 'Plutón';
      if (current.visible) showClose(body.current, clock.elapsedTime);
      return;
    }
    const { frame, field, days, day, faintest } = view.current;
    if (name === 'Plutón' && faintest < PLUTO_MAGNITUDE) {
      current.visible = false;
      return;
    }
    const { place } = usePlanetarium.getState();
    const sight = sightOf(name, days, place);
    const at = planeAt(frame, sight.way);
    // Lo que no llega a un píxel se ve como un punto.
    const radius = Math.max(sight.size / field, 2.6 / pixels);
    current.visible =
      at !== null &&
      Math.hypot(...at) / field < 1.5 + radius * (name in MOON_COUNT ? FARTHEST_MOON : 2.4);
    if (!at || !current.visible) return;
    // El Sol, detrás de todo; la Luna, delante.
    const layer = name === 'Luna' ? 300 : name === 'Sol' ? -300 : 0;
    const { pole, prime } = axesOf(name, days, sight.distance);
    const east = cross(pole, prime);
    const [x, y, z] = [prime, pole, scale(east, -1)].map((axis) => inView(frame, axis));
    basis.makeBasis(col(x!), col(y!), col(z!)).scale(new Vector3(radius, radius, radius));
    basis.setPosition(at[0] / field, at[1] / field, layer);
    const local = (v: Vec3): Vec3 => [dot(v, prime), dot(v, pole), -dot(v, east)];
    const sun = local(sight.sun);
    const own = (body.current.material as ShaderMaterial).uniforms;
    own.sun!.value.set(...sun);
    own.sunView!.value.set(...inView(frame, sight.sun));
    own.sky!.value.setRGB(0.09 * day, 0.2 * day, 0.42 * day);
    for (const mesh of [body.current, rings.current]) {
      if (!mesh) continue;
      mesh.matrix.copy(basis);
      mesh.matrixWorldNeedsUpdate = true;
    }
    if (rings.current) {
      const ring = (rings.current.material as ShaderMaterial).uniforms;
      ring.sun!.value.set(...sun);
      ring.sky!.value.copy(own.sky!.value);
    }
    if (name === 'Luna') {
      const shade = moonShade(days);
      own.offset!.value.set(...inView(frame, shade?.offset ?? [0, 0, 0]));
      own.umbra!.value = shade?.umbra ?? 0;
      own.penumbra!.value = shade?.penumbra ?? 0;
    }
    if (!moons.current) return;
    const planet = GLOBES[name].radius;
    const others = own.others!.value as Vector4[];
    moonsOf(name, days, sight.distance, sight.way).forEach(
      ({ from, radius: wide, color, mag }, i) => {
        const place = scale(from, 1 / planet);
        others[i]!.set(...local(place), wide / planet);
        const mesh = moons.current!.children[i] as Mesh;
        const spot = scale(inView(frame, place), radius);
        mesh.position.set(at[0] / field + spot[0], at[1] / field + spot[1], layer + spot[2]);
        // Un par de píxeles como poco: si no, con poco aumento desaparecerían.
        mesh.scale.setScalar(Math.max((wide / planet) * radius, 3.2 / pixels));
        // Una fracción de lo que brilla: si no, las débiles no se verían en la pantalla.
        const moon = (mesh.material as ShaderMaterial).uniforms;
        moon.color!.value.set(...color);
        moon.gain!.value = Math.min(Math.max(1.15 - (mag - 8) * 0.2, 0.3), 1.1);
        mesh.visible = mag < faintest;
        const toSun = inView(frame, sight.sun);
        moon.sun!.value.set(...toSun);
        // En la sombra del planeta se apaga.
        const [ox, oy, oz] = inView(frame, scale(place, -planet / wide));
        moon.others!.value[0].set(ox, oy, oz, planet / wide);
      },
    );
  });
  const moonUniforms = useMemo(
    () =>
      Array.from({ length: MOON_COUNT[name] ?? 0 }, () => ({
        ...uniforms,
        mapped: { value: 0 },
        rocky: { value: 1 },
        gain: { value: 1.1 },
        color: { value: new Color() },
        flat_: { value: 0 },
        sun: { value: new Vector3() },
        others: { value: noShades() },
      })),
    [uniforms, name],
  );
  return (
    <group ref={group}>
      <mesh ref={body} matrixAutoUpdate={false} frustumCulled={false}>
        <sphereGeometry args={[1, 128, 96]} />
        <shaderMaterial
          key={map.uuid}
          vertexShader={GLOBE_VERTEX}
          fragmentShader={GLOBE_FRAGMENT}
          uniforms={uniforms}
        />
      </mesh>
      {name === 'Saturno' && <Rings mesh={rings} />}
      {name in MOON_COUNT && (
        <group ref={moons}>
          {moonUniforms.map((own, i) => (
            <mesh key={i} frustumCulled={false}>
              <sphereGeometry args={[1, 24, 16]} />
              <shaderMaterial
                vertexShader={GLOBE_VERTEX}
                fragmentShader={GLOBE_FRAGMENT}
                uniforms={own}
              />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

/** rad que se ladea hacia un lado y otro, y lo que asoma el polo norte. */
const [SWING, NOD] = [0.7, 0.35];
/** De dónde viene la luz: de un lado, para que se note que es una bola. */
const LAMP: Vec3 = [-0.35, 0.25, 0.9];

/** Plutón como lo vio la sonda: con el corazón, que está en el centro del mapa, de cara. */
function showClose(mesh: Mesh, seconds: number): void {
  const turn = SWING * Math.sin(seconds * 0.25);
  const nod = ([x, y, z]: Vec3): Vec3 => [
    x,
    y * Math.cos(NOD) - z * Math.sin(NOD),
    y * Math.sin(NOD) + z * Math.cos(NOD),
  ];
  const x = nod([Math.sin(turn), 0, Math.cos(turn)]);
  const y = nod([0, 1, 0]);
  const z = cross(x, y);
  const size = 0.72;
  mesh.matrix.makeBasis(col(x), col(y), col(z)).scale(new Vector3(size, size, size));
  mesh.matrixWorldNeedsUpdate = true;
  const { uniforms } = mesh.material as ShaderMaterial;
  uniforms.sun!.value.set(dot(LAMP, x), dot(LAMP, y), dot(LAMP, z)).normalize();
  uniforms.sky!.value.setRGB(0, 0, 0);
}

function Rings({ mesh }: { mesh: RefObject<Mesh | null> }) {
  const uniforms = useMemo(
    () => ({ sun: { value: new Vector3() }, sky: { value: new Color(0, 0, 0) } }),
    [],
  );
  const flat = useMemo(() => new Matrix4().makeRotationX(-Math.PI / 2), []);
  return (
    <mesh ref={mesh} matrixAutoUpdate={false} frustumCulled={false} renderOrder={2}>
      <ringGeometry args={[1.23, 2.28, 160]} onUpdate={(made) => lay(made, flat)} />
      <shaderMaterial
        vertexShader={RING_VERTEX}
        fragmentShader={RING_FRAGMENT}
        uniforms={uniforms}
        side={DoubleSide}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

/** Tumba el aro en el plano del ecuador, una sola vez. */
function lay(made: Mesh['geometry'], flat: Matrix4): void {
  if (made.userData.laid) return;
  made.userData.laid = true;
  made.applyMatrix4(flat);
}

function aimUniforms() {
  return {
    way: { value: new Vector3() },
    right: { value: new Vector3() },
    up: { value: new Vector3() },
    field: { value: 1 },
    fade: { value: 1 },
  };
}

function setAim(material: ShaderMaterial, { frame, field, day }: View): void {
  const own = material.uniforms;
  own.way!.value.set(...frame.way);
  own.right!.value.set(...frame.right);
  own.up!.value.set(...frame.up);
  own.field!.value = field;
  own.fade!.value = 1 - day;
}

/** Las estrellas del catálogo, y las compañeras de las que son dos. */
function Stars({ data, view }: { data: SkyData; view: RefObject<View | null> }) {
  const geometry = useMemo(() => {
    const named = [...data.named, ...data.more];
    const all = starsOf(data);
    const pairs = Object.entries(DOUBLES).flatMap(([name, pair]) => {
      const main = named.find(([one]) => one === name);
      if (!main) return [];
      // Se cuenta desde la del catálogo, que está redondeada: la pareja tiene que salir en su sitio.
      const wanted = directionFrom(main[1], main[2]);
      const star = all.reduce((best, one) =>
        dot(one.at, wanted) > dot(best.at, wanted) ? one : best,
      );
      return [
        { of: star, at: companionAt(star.at, pair), mag: pair.mag, color: starColor(pair.bv) },
      ];
    });
    // El catálogo ya trae alguna compañera, pero redondeada: se quita, y va la buena.
    const isTwin = (one: SkyPoint) =>
      pairs.some(({ of }) => of !== one && dot(of.at, one.at) > Math.cos(120 * ARCSECOND));
    return pointsOf([
      ...all.filter((one) => !isTwin(one)),
      ...pairs,
      // Sin ellas no se notaría que Plutón se mueve.
      ...starsOf({ ...data, stars: plutoStars }),
    ]);
  }, [data]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({ ...aimUniforms(), ratio: { value: 1 }, faintest: { value: 99 } }),
    [],
  );
  const hidden = useTelescope(({ target, close }) => close || Boolean(target.far));
  useFrame(({ gl }) => {
    if (!material.current || !view.current) return;
    setAim(material.current, view.current);
    material.current.uniforms.ratio!.value = gl.getPixelRatio();
    material.current.uniforms.faintest!.value = Math.min(view.current.faintest, 99);
  });
  return (
    <points geometry={geometry} frustumCulled={false} visible={!hidden} renderOrder={-2}>
      <shaderMaterial
        ref={material}
        vertexShader={STARS_VERTEX}
        fragmentShader={STARS_FRAGMENT}
        uniforms={uniforms}
        blending={AdditiveBlending}
        transparent
        depthWrite={false}
      />
    </points>
  );
}

const directionFrom = (ascension: number, declination: number): Vec3 => {
  const [a, d] = [(ascension * Math.PI) / 180, (declination * Math.PI) / 180];
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
};

function Photo({
  file,
  wide,
  way,
  layer,
  isClose,
  view,
}: {
  file: string;
  wide: number;
  way: Vec3;
  layer: number;
  isClose: boolean;
  view: RefObject<View | null>;
}) {
  const map = useImage(file);
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(() => {
    const { east, north } = compassAt(way);
    return {
      ...aimUniforms(),
      map: { value: map },
      center: { value: col(way) },
      east: { value: col(east) },
      north: { value: col(north) },
      wide: { value: (wide * Math.PI) / 180 },
      layer: { value: layer },
      soft: { value: 0.5 },
    };
  }, [map, way, wide, layer]);
  useFrame(() => {
    if (!material.current || !view.current) return;
    setAim(material.current, view.current);
    // La grande solo se difumina si se ve entera.
    const isWhole = view.current.field > ((wide / 2) * Math.PI) / 180;
    material.current.uniforms.soft!.value = isClose || isWhole ? 0.5 : 0.96;
  });
  return (
    <mesh frustumCulled={false} renderOrder={-5 + layer / 1000 + 1}>
      <planeGeometry args={[1, 1, 12, 12]} />
      <shaderMaterial
        key={map.uuid}
        ref={material}
        vertexShader={PHOTO_VERTEX}
        fragmentShader={PHOTO_FRAGMENT}
        uniforms={uniforms}
        side={DoubleSide}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

function Photos({ data, view }: { data: SkyData; view: RefObject<View | null> }) {
  const name = useTelescope(({ target }) => target.name);
  const found = data.deep.find(([one]) => one === name);
  if (!found) return null;
  const way = directionFrom(found[1], found[2]);
  return photosOf(name, found[5]).map(({ file, wide }, i) => (
    <Photo
      key={file}
      file={file}
      wide={wide}
      way={way}
      layer={-800 + i * 10}
      isClose={i > 0}
      view={view}
    />
  ));
}

/** Calcula hacia dónde se mira, antes que nadie, y avisa de dónde van los nombres. */
function Aim({
  onView,
  onLabels,
}: {
  onView: (view: View) => void;
  onLabels: (labels: EyepieceLabel[]) => void;
}) {
  const wait = useRef(1);
  useFrame(({ scene }, delta) => {
    const now = viewNow();
    onView(now);
    const { day } = now;
    (scene.background as Color).setRGB(0.09 * day, 0.2 * day, 0.42 * day);
    wait.current += delta;
    if (wait.current < 0.1) return;
    wait.current = 0;
    onLabels(labelsOf(now));
  }, -1);
  return null;
}

/** Lo que ocupa un nombre, en partes del campo: alto, y ancho de cada letra. */
const [LINE, LETTER] = [0.055, 0.026];

function labelsOf({ frame, field, days, faintest }: View): EyepieceLabel[] {
  const { place } = usePlanetarium.getState();
  const { target } = useTelescope.getState();
  const [flipX, flipY] = flipNow();
  const labels: EyepieceLabel[] = [];
  const put = (name: string, way: Vec3) => {
    const at = planeAt(frame, way);
    if (!at) return;
    const [x, y] = [(at[0] / field) * flipX, (at[1] / field) * flipY];
    if (Math.hypot(x, y) > 0.95) return;
    // El que pisaría a otro más brillante espera a que se amplíe.
    const isFree = labels.every(
      (other) =>
        Math.abs(other.y - y) > LINE ||
        Math.abs(other.x - x) > ((other.name.length + name.length) / 2) * LETTER,
    );
    if (isFree) labels.push({ name, x, y });
  };
  for (const name of GLOBE_NAMES) {
    const { way, distance, size } = sightOf(name, days, place);
    if (dot(way, frame.way) < 0.99) continue;
    if (name === 'Plutón' && faintest < PLUTO_MAGNITUDE) continue;
    if ((name !== target.name || name === 'Plutón') && size / field < 0.5) put(name, way);
    const near = scale(way, distance);
    for (const { name: moon, from, mag } of moonsOf(name, days, distance, way)) {
      if (mag > faintest) continue;
      // Detrás del planeta no se ve.
      const isBehind = dot(from, way) > 0;
      const aside = Math.hypot(...add(from, scale(way, -dot(from, way))));
      if (!isBehind || aside > GLOBES[name].radius) put(moon, unit(add(near, from)));
    }
  }
  return labels;
}
const unit = (v: Vec3): Vec3 => scale(v, 1 / Math.hypot(...v));

/** Lo que se ve por el ocular, en un lienzo cuadrado: el campo toca los cuatro lados. */
export function EyepieceView({
  data,
  onLabels,
}: {
  data: SkyData;
  onLabels: (labels: EyepieceLabel[]) => void;
}) {
  const view = useRef<View | null>(null);
  const mine = useRig((state) => state.mine);
  return (
    <Canvas
      orthographic
      camera={{ manual: true, position: [0, 0, 0] }}
      onCreated={({ camera, scene }) => {
        scene.background = new Color(0, 0, 0);
        camera.projectionMatrix.makeOrthographic(-1, 1, 1, -1, -1000, 1000);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }}
      flat
    >
      <Aim
        onView={(now) => {
          view.current = now;
        }}
        onLabels={onLabels}
      />
      <Photos data={data} view={view} />
      <Stars data={data} view={view} />
      {GLOBE_NAMES.map((name) => (
        <GlobeDisk key={name} name={name} view={view} />
      ))}
      {mine && <Lens />}
    </Canvas>
  );
}
