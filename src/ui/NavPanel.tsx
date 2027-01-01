import { railEnd, railName, RAILS, SLED_START } from '@/entities/mechanics/sled';
import {
  ANNEX,
  BUILDING,
  DOME,
  DOORWAY,
  FIELDS,
  HALF_D,
  LOOP,
  OBSERVATORY,
  TUNNEL_HALL,
  YARD,
} from '@/game/level/dimensions';
import { RINGS } from '@/game/level/rings';
import { ROAD } from '@/game/level/road';
import { useKeyNames } from '@/state/keys';
import { useSessionStore, type Nav } from '@/state/sessionStore';
import { cardinalOf, headingTo, metres, sideOf, turnTo, type Spot } from '@/systems/navigation';

/** La persiana: a donde se vuelve. */
const HOME: Spot = { x: DOORWAY.x, z: HALF_D };
/** m desde los que la nave ya no se busca. */
const AT_HOME = 60;
/** m que se ven alrededor en el mapa pequeño: a pie, conduciendo y volando. */
const SCOPE = { foot: 90, ride: 300, high: 800 } as const;
const HIGH = 25;

const ringOf = (next: number): Spot => {
  const [x, , z] = RINGS.rings[next % RINGS.rings.length]!.at;
  return { x, z };
};

/** El terreno, en m, con el norte arriba. */
function Ground() {
  const { west, east, north, south } = BUILDING;
  return (
    <g>
      <rect
        className="map__yard"
        x={YARD.left}
        y={north - 4}
        width={YARD.right - YARD.left}
        height={YARD.to - north + 4}
      />
      <rect
        className="map__loop"
        x={LOOP.west}
        y={LOOP.north}
        width={LOOP.east - LOOP.west}
        height={LOOP.south - LOOP.north}
        strokeWidth={LOOP.width}
      />
      <rect
        className="map__road"
        x={ROAD.x - ROAD.width / 2}
        y={ROAD.from}
        width={ROAD.width}
        height={ROAD.length}
      />
      <path className="map__road-line" d={`M${ROAD.x} ${ROAD.from}v${ROAD.length}`} />
      {RAILS.map((rail) => (
        <path key={rail.x} className="map__rail" d={`M${rail.x} ${SLED_START}V${railEnd(rail)}`} />
      ))}
      {RINGS.rings.map(({ at: [x, , z] }) => (
        <circle key={`${x}/${z}`} className="map__ring" cx={x} cy={z} r={RINGS.radius} />
      ))}
      <rect
        className="map__lab"
        x={OBSERVATORY.x[0]}
        y={OBSERVATORY.z[0]}
        width={OBSERVATORY.x[1] - OBSERVATORY.x[0]}
        height={OBSERVATORY.z[1] - OBSERVATORY.z[0]}
      />
      <rect
        className="map__lab"
        x={TUNNEL_HALL.x[0]}
        y={TUNNEL_HALL.z[0]}
        width={TUNNEL_HALL.x[1] - TUNNEL_HALL.x[0]}
        height={TUNNEL_HALL.z[1] - TUNNEL_HALL.z[0]}
      />
      <circle className="map__lab" cx={DOME.x} cy={DOME.z} r={DOME.radius} />
      <rect
        className="map__lab"
        x={ANNEX.x[0]}
        y={ANNEX.z[0]}
        width={ANNEX.x[1] - ANNEX.x[0]}
        height={ANNEX.z[1] - ANNEX.z[0]}
      />
      <rect
        className="map__lab"
        x={FIELDS.x[0]}
        y={FIELDS.z[0]}
        width={FIELDS.x[1] - FIELDS.x[0]}
        height={FIELDS.z[1] - FIELDS.z[0]}
      />
      <rect className="map__lab" x={west} y={north} width={east - west} height={south - north} />
    </g>
  );
}

/** Flecha de quien juega, en px, apuntando a su rumbo. */
const Me = ({ x = 0, y = 0, heading }: { x?: number; y?: number; heading: number }) => (
  <path
    className="map__me"
    d="M0 -9L6.500 7L0 3.500L-6.500 7Z"
    transform={`translate(${x} ${y}) rotate(${heading})`}
  />
);

const SIZE = 84;

/** Mapa pequeño, centrado en quien juega. Lo que se sale se señala en el borde. */
function MiniMap({ nav, next }: { nav: Nav; next: number | null }) {
  const scope = !nav.isRiding ? SCOPE.foot : nav.height > HIGH ? SCOPE.high : SCOPE.ride;
  const scale = SIZE / scope;
  const pin = (spot: Spot, name: string) => {
    const [x, y] = [(spot.x - nav.x) * scale, (spot.z - nav.z) * scale];
    const far = Math.hypot(x, y);
    const part = far > SIZE - 8 ? (SIZE - 8) / far : 1;
    return <circle className={`map__pin map__pin--${name}`} cx={x * part} cy={y * part} r="5" />;
  };
  return (
    <svg
      className="map"
      viewBox={`${-SIZE - 2} ${-SIZE - 2} ${2 * SIZE + 4} ${2 * SIZE + 4}`}
      aria-hidden="true"
    >
      <clipPath id="map-round">
        <circle r={SIZE} />
      </clipPath>
      <circle className="map__field" r={SIZE} />
      <g clipPath="url(#map-round)">
        <g transform={`scale(${scale}) translate(${-nav.x} ${-nav.z})`}>
          <Ground />
        </g>
      </g>
      <text className="map__north" y={-SIZE + 13}>
        N
      </text>
      {pin(HOME, 'home')}
      {next !== null && pin(ringOf(next), 'ring')}
      <Me heading={nav.heading} />
    </svg>
  );
}

/** Grados que se ven a cada lado en la brújula, y px por grado. */
const VISIBLE = 60;
const STEP = 2.4;
const MARKS = Array.from({ length: 24 }, (_, i) => i * 15);

/** Tira de brújula: el rumbo en medio, y hacia dónde quedan la nave y el aro que toca. */
function Compass({ nav, next }: { nav: Nav; next: number | null }) {
  const pin = (spot: Spot, name: string) => {
    const off = turnTo(nav.heading, headingTo(nav, spot));
    const x = Math.max(-VISIBLE, Math.min(VISIBLE, off)) * STEP;
    // Si los dos se salen por el mismo lado, uno no tapa al otro.
    const inner = name === 'ring' && Math.abs(off) > VISIBLE ? -Math.sign(off) * 14 : 0;
    // Fuera de la vista, una flecha dice hacia qué lado girar.
    const shape =
      Math.abs(off) <= VISIBLE ? 'M-6 0H6L0 9Z' : off > 0 ? 'M-4 -1V11L6 5Z' : 'M4 -1V11L-6 5Z';
    return (
      <path className={`map__pin--${name}`} d={shape} transform={`translate(${x + inner} -22)`} />
    );
  };
  return (
    <svg
      className="compass"
      viewBox="-160 -26 320 52"
      aria-label={`Rumbo ${nav.heading}°, ${cardinalOf(nav.heading)}`}
    >
      <rect x="-160" y="-26" width="320" height="52" rx="6" />
      {MARKS.map((mark) => {
        const off = turnTo(nav.heading, mark);
        if (Math.abs(off) > VISIBLE) return null;
        const isNamed = mark % 45 === 0;
        return (
          <g key={mark} transform={`translate(${off * STEP} 0)`}>
            <path d={isNamed ? 'M0 -10V-2' : 'M0 -10V-6'} />
            {isNamed && <text y="12">{cardinalOf(mark)}</text>}
          </g>
        );
      })}
      <path className="compass__here" d="M0 -12V0" />
      <text className="compass__degrees" y="23">
        {nav.heading}°
      </text>
      {pin(HOME, 'home')}
      {next !== null && pin(ringOf(next), 'ring')}
    </svg>
  );
}

const BIG = 300;

/** Mapa grande: siempre caben la nave y quien juega. */
function BigMap({ nav, next }: { nav: Nav; next: number | null }) {
  const keyOf = useKeyNames();
  const [cx, cz] = [(nav.x + HOME.x) / 2, (nav.z + HOME.z) / 2];
  const half = Math.max(260, Math.abs(nav.x - HOME.x) * 0.65, Math.abs(nav.z - HOME.z) * 0.65);
  const scale = BIG / half;
  const place = ({ x, z }: Spot) => [(x - cx) * scale, (z - cz) * scale] as const;
  const [mx, my] = place(nav);
  const isIn = ([x, y]: readonly [number, number]) => Math.max(Math.abs(x), Math.abs(y)) < BIG - 12;
  // 1, 2 o 5 seguido de ceros, de un cuarto del mapa como mucho.
  const ten = 10 ** Math.floor(Math.log10(half / 2));
  const bar = [5, 2, 1].map((n) => n * ten).find((n) => n <= half / 2)!;
  const labels: readonly (readonly [string, Spot])[] = [
    ['Nave', { x: 0, z: BUILDING.north - 14 / scale }],
    ['Carretera', { x: ROAD.x - 40 / scale, z: ROAD.from + 0.55 * half }],
    ['Circuito de aros', { x: 290, z: 655 }],
    ...RAILS.map(
      (rail) => [`Vía de ${railName(rail)}`, { x: rail.x + 45 / scale, z: railEnd(rail) }] as const,
    ),
  ];
  return (
    <section className="big-map" aria-label="Mapa">
      <svg viewBox={`${-BIG} ${-BIG} ${2 * BIG} ${2 * BIG}`}>
        <rect className="map__field" x={-BIG} y={-BIG} width={2 * BIG} height={2 * BIG} />
        <g transform={`scale(${scale}) translate(${-cx} ${-cz})`}>
          <Ground />
        </g>
        {labels.map(([name, spot]) => {
          const at = place(spot);
          return (
            isIn(at) && (
              <text key={name} x={at[0]} y={at[1]}>
                {name}
              </text>
            )
          );
        })}
        <circle className="map__pin--home" cx={place(HOME)[0]} cy={place(HOME)[1]} r="5" />
        {next !== null && isIn(place(ringOf(next))) && (
          <circle
            className="map__pin--ring"
            cx={place(ringOf(next))[0]}
            cy={place(ringOf(next))[1]}
            r="6"
          />
        )}
        <Me x={mx} y={my} heading={nav.heading} />
        <text className="map__north" x={BIG - 24} y={-BIG + 30}>
          N ↑
        </text>
        <path className="map__bar" d={`M${-BIG + 20} ${BIG - 20}h${bar * scale}`} />
        <text x={-BIG + 20 + (bar * scale) / 2} y={BIG - 28}>
          {metres(bar)}
        </text>
      </svg>
      <p>
        {wayHome(nav)} <kbd>{keyOf('map')}</kbd> cerrar
      </p>
    </section>
  );
}

function wayHome(nav: Nav): string {
  const away = Math.hypot(nav.x - HOME.x, nav.z - HOME.z);
  if (away < AT_HOME) return 'Estás junto a la nave.';
  return `Nave a ${metres(away)}: ${sideOf(turnTo(nav.heading, headingTo(nav, HOME)))}.`;
}

/** Brújula y mapa: fuera de la nave se ven siempre; el grande se abre también dentro. */
export function NavPanel() {
  const nav = useSessionStore((state) => state.nav);
  const isOpen = useSessionStore((state) => state.mapOpen);
  const next = useSessionStore((state) => state.rings?.next ?? null);
  // Por la vía no hay forma de perderse, y su cuadro ocupa ese sitio.
  const onRails = useSessionStore((state) => state.sled !== null);
  const keyOf = useKeyNames();
  if (!nav) return null;
  if (isOpen) return <BigMap nav={nav} next={next} />;
  if (!nav.isOutdoors || onRails) return null;
  return (
    <>
      {nav.isRiding && <Compass nav={nav} next={next} />}
      <section className="nav" aria-label="Orientación">
        <MiniMap nav={nav} next={next} />
        <p>
          <strong>{cardinalOf(nav.heading)}</strong> {nav.heading}°
        </p>
        <p>{wayHome(nav)}</p>
        <p>
          <kbd>{keyOf('map')}</kbd> mapa
        </p>
      </section>
    </>
  );
}
