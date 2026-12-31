import { describe, expect, it } from 'vitest';
import { degToRad, quatFromEuler, type Quat, type Vec3 } from '@/core/math';
import { cloneFragment, withFragment } from '@/editor/fragment';
import {
  withConnections,
  withEntities,
  withoutConnection,
  withoutEntities,
} from '@/editor/history';
import { movePiece } from '@/editor/mounting';
import { linkPoints, throughPulley, type LinkPoint } from '@/editor/linking';
import { placeFragment } from '@/editor/placeFragment';
import type { SurfaceHit } from '@/editor/placement';
import { resizeEntity } from '@/editor/transform';
import { categories } from '@/entities/categories';
import { createConnection, type ConnectionKind } from '@/entities/connections';
import { DEFAULT_PROGRAM, type Rule } from '@/entities/program';
import { createEntity, type EntityOptions } from '@/entities/registry';
import { sketchParams, type SketchKind } from '@/entities/sketch';
import type { Point2 } from '@/core/outline';
import { PLACES, rulesOf } from '@/entities/simulation';
import { SUBSTANCES } from '@/entities/substances';
import { torchOf } from '@/systems/thermal/furnace';
import { extinguisherOf } from '@/systems/thermal/extinguisher';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import type { PlayerIntent } from '@/game/player/Player';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from '@/game/runtime/GameRuntime';
import type { FlightCommand } from '@/systems/flight/Autopilot';
import { createLessonWorld, lessonOf, lessons, type Lesson } from '@/lessons';
import type { TelescopeView } from '@/lessons/types';
import { MODELS, type Rig } from '@/systems/astronomy/optics';
import { HAND, type Page } from '@/systems/notebook/types';
import { mount } from './rigStore';
import { parseLab, serializeLab } from '@/persistence/format';

const STILL: PlayerIntent = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };

/** Un alumno que hace las lecciones con las mismas operaciones que la interfaz. */
class Student {
  private intent = STILL;

  private constructor(
    private readonly game: GameRuntime,
    public world: WorldDocument,
  ) {}

  static async start(lesson: Lesson) {
    const world = createLessonWorld(lesson);
    const game = await GameRuntime.create(createWorkshop(), world);
    if (lesson.openDoor) {
      game.door.setOpen(true);
      for (let i = 0; i < 200; i++) game.advance(1 / 60, STILL);
    }
    return new Student(game, world);
  }

  /** Lo que mira por el telescopio. */
  private telescope: TelescopeView | null = null;

  get context() {
    return {
      world: this.world,
      lab: this.game,
      telescope: this.telescope,
      notebook: this.notebook,
    };
  }

  /** Su cuaderno: lo que ha ido apuntando. */
  private notebook: Page | null = null;

  /** Apunta `x` y lo que marca un aparato, o lo que marcan dos. */
  note(x: number | [name: string, key: string], [name, key]: [string, string]) {
    const read = (of: string, what: string) =>
      this.game.gaugeOf(this.named(of).id)!.quantities.find((one) => one.key === what)!.value!;
    const value = typeof x === 'number' ? x : read(...x);
    const page = this.notebook ?? { id: '1', title: '', x: HAND, y: HAND, rows: [] };
    this.notebook = { ...page, rows: [...page.rows, [value, read(name, key)]] };
  }

  private show(world: WorldDocument) {
    this.world = world;
    this.game.sync(world);
  }

  one(type: string, index = 0): EntityRecord {
    return Object.values(this.world.entities).filter((entity) => entity.type === type)[index]!;
  }

  place(type: string, hit: SurfaceHit) {
    const part = createEntity(type);
    const alone = { entities: [part], connections: [], controls: {}, programs: {} };
    const others = Object.values(this.world.entities);
    const options = { yaw: 0, grid: 0.05, scale: 1 };
    const { fragment } = placeFragment(alone, hit, options, others);
    this.show(withFragment(this.world, cloneFragment(fragment)));
  }

  look = (from: Vec3, direction: Vec3) => this.game.pickWater(from, direction);

  aim(target: string, changes: Partial<Rig>) {
    const rig = mount(changes, this.telescope?.rig ?? MODELS[0]!.rig);
    this.telescope = { target, rig };
  }

  /** Señala un eje tumbado, a esa X. */
  along(target: EntityRecord, x: number): SurfaceHit {
    const [, y, z] = target.transform.position;
    return { target, point: [x, y, z], normal: [0, 1, 0] };
  }

  placeOnFloor(type: string, x: number, z: number) {
    this.place(type, { target: null, point: [x, 0, z], normal: [0, 1, 0] });
  }

  /** Señala una pieza alta y fina a cierta altura. */
  placeOn(type: string, target: EntityRecord, y: number) {
    const [x, , z] = target.transform.position;
    this.place(type, { target, point: [x, y, z], normal: [0, 1, 0] });
  }

  resize(entity: EntityRecord, params: PartParams) {
    this.show(withEntities(this.world, [resizeEntity(entity, params)]));
  }

  raise(entity: EntityRecord, by: number) {
    const [x, y, z] = entity.transform.position;
    const transform = { ...entity.transform, position: [x, y + by, z] as const };
    this.show(movePiece(this.world, { ...entity, transform }, null));
  }

  join(kind: ConnectionKind, a: EntityRecord, b: EntityRecord, terminals?: [string, string]) {
    this.show(withConnections(this.world, [createConnection(kind, a.id, b.id, { terminals })]));
  }

  wire(a: EntityRecord, from: string, b: EntityRecord, to: string) {
    this.join('wire', a, b, [from, to]);
  }

  /** Cuerda de `from`, por una polea, a un punto de `to`. */
  tie(from: EntityRecord, pulley: EntityRecord, to: EntityRecord, point: Vec3) {
    const at = (entity: EntityRecord, where: Vec3 = [0, 0, 0]): LinkPoint => ({
      entity: entity.id,
      point: where,
      normal: [0, 1, 0],
    });
    const start = throughPulley(at(from), at(pulley), this.world.entities)!;
    const result = linkPoints('rope', start, at(to, point), this.world);
    if (!('connection' in result)) throw new Error('no se ató');
    this.show(withConnections(this.world, [result.connection]));
  }

  cut(a: EntityRecord, b: EntityRecord) {
    const link = Object.values(this.world.connections).find(
      (candidate) => candidate.a === a.id && candidate.b === b.id,
    )!;
    this.show(withoutConnection(this.world, link.id));
  }

  set(entity: EntityRecord, value: number) {
    this.show({ ...this.world, controls: { ...this.world.controls, [entity.id]: value } });
  }

  /** Arrastra una pieza por la superficie en la que está. */
  slide(entity: EntityRecord, x: number) {
    const [, y, z] = entity.transform.position;
    const transform = { ...entity.transform, position: [x, y, z] as const };
    this.show(movePiece(this.world, { ...entity, transform }, null));
  }

  moveTo(entity: EntityRecord, position: Vec3) {
    this.show(
      withEntities(this.world, [{ ...entity, transform: { ...entity.transform, position } }]),
    );
  }

  add(type: string, position: Vec3, options: EntityOptions, rotation: Quat) {
    const piece = createEntity(type, { ...options, transform: { position, rotation } });
    this.show(withEntities(this.world, [piece]));
  }

  turn(entity: EntityRecord, degrees: number) {
    const rotation = quatFromEuler(0, degToRad(degrees), 0);
    this.show(
      withEntities(this.world, [{ ...entity, transform: { ...entity.transform, rotation } }]),
    );
  }

  remake(entity: EntityRecord, materialId: EntityRecord['materialId']) {
    this.show(withEntities(this.world, [{ ...entity, materialId }]));
  }

  remove(entity: EntityRecord) {
    this.show(withoutEntities(this.world, [entity.id]));
  }

  named = (name: string) =>
    Object.values(this.world.entities).find((entity) => entity.name === name)!;

  adjust(kind: ConnectionKind, params: PartParams) {
    const link = Object.values(this.world.connections).find((other) => other.kind === kind)!;
    this.show(withConnections(this.world, [{ ...link, params: { ...link.params, ...params } }]));
  }

  /** Regla de la salida S1 de una placa. */
  program(entity: EntityRecord, rule: Partial<Rule>) {
    const program = DEFAULT_PROGRAM.map((old, i) => (i === 0 ? { ...old, ...rule } : old));
    this.show({ ...this.world, programs: { ...this.world.programs, [entity.id]: program } });
  }

  hold = (entity: EntityRecord | null) => this.game.press(entity?.id ?? null);
  /** Aprieta y suelta, como con el dedo. */
  tap(entity: EntityRecord) {
    this.hold(entity);
    this.wait(() => false, 0.3);
    this.hold(null);
  }

  gravity(value: number) {
    this.show({ ...this.world, simulation: { gravity: [0, -value, 0] } });
  }

  rules(simulation: Partial<WorldDocument['simulation']>) {
    this.show({ ...this.world, simulation: { ...this.world.simulation, ...simulation } });
  }

  /** El botón rojo del poste de la vía. */
  launch() {
    const sled = this.one('vehicle.sled');
    this.turnOn(sled);
    expect(this.game.launch(sled.id)).toBe(true);
  }

  /** Deja pasar unos segundos con el día corriendo. */
  live(seconds: number) {
    const { hour, pace } = rulesOf(this.world.simulation);
    for (let time = 0; time < seconds; time += 0.5) {
      this.game.moment = { hour: (hour + (time * pace) / 3600) % 24 };
      this.wait(() => false, 0.5);
    }
  }

  turnOn(entity: EntityRecord) {
    this.show({ ...this.world, running: [entity.id] });
  }

  turnOff = () => this.show({ ...this.world, running: [] });

  /** Para la mesa de órbitas, cambia un astro y la vuelve a poner en marcha. */
  relaunch(name: string, params: PartParams) {
    this.turnOff();
    this.resize(this.named(name), params);
    this.turnOn(this.one('astronomy.table'));
  }

  /** Lo que hace la hoja de dibujo con una pieza ya hecha. */
  redraw(entity: EntityRecord, corners: readonly Point2[], kind: SketchKind) {
    const sketch = { corners: corners.map((at) => ({ at })), holes: [] };
    const params = { ...entity.params, ...sketchParams(sketch, kind) };
    this.show(withEntities(this.world, [{ ...entity, params }]));
  }

  /** De pie delante de una pieza: desde dónde y hacia dónde le echa algo. */
  private facing(entity: EntityRecord, away: number): [Vec3, Vec3] {
    const [x, y, z] = this.game.poseOf(entity.id)!.position;
    return [
      [x, y, z + away],
      [0, 0, -1],
    ];
  }

  torch(entity: EntityRecord) {
    const model = torchOf(createEntity('chemistry.torch'))!;
    const lit = this.wait(() => {
      // Se apunta en cada fotograma.
      this.game.aimTorch(model, ...this.facing(entity, 0.8), true);
      return this.game.burnOf(entity.id)?.burning === true;
    }, 20);
    this.game.aimTorch(null);
    expect(lit).toBe(true);
  }

  /** Pasa la llama por unos puntos, uno por paso de `each` s. `gas`: 0, propano; 1, acetileno. */
  flame(gas: number, path: readonly Vec3[], each: number) {
    const model = torchOf(createEntity('chemistry.torch', { params: { gas } }))!;
    for (const [x, y, z] of path)
      this.wait(() => {
        this.game.aimTorch(model, [x, y, z + 0.4], [0, 0, -1], true);
        return false;
      }, each);
    this.game.aimTorch(null);
  }

  /** `agent`: 0, CO₂; 1, agua. */
  spray(entity: EntityRecord, agent: number) {
    const tool = createEntity('chemistry.extinguisher', { params: { agent } });
    this.game.aimExtinguisher(extinguisherOf(tool)!, ...this.facing(entity, 2), true);
    this.wait(() => false, 1.5);
    this.game.aimExtinguisher(null);
  }

  grab(entity: EntityRecord) {
    const hand = { position: [2, 1.2, 3] as const, rotation: [0, 0, 0, 1] as const };
    expect(this.game.carry(entity.id, hand)).toBe(true);
  }

  /** Pilota el dron con el mando, y espera a que llegue. */
  fly(command: Partial<FlightCommand>, until?: () => boolean) {
    const still = { forward: 0, side: 0, climb: 0, turn: 0 };
    this.game.pilot(this.one('automation.autopilot').id, { ...still, ...command });
    if (until) this.wait(until, 10);
    if (until) this.game.pilot(this.one('automation.autopilot').id, still);
  }
  riseOf(type: string) {
    const { id, transform } = this.one(type);
    return this.game.poseOf(id)!.position[1] - transform.position[1];
  }
  /** Lo suelta sobre un vehículo, y va a su sitio. */
  addOn(type: string, car: EntityRecord) {
    this.place(type, { target: car, point: car.transform.position, normal: [0, 1, 0] });
  }

  /** Aprieta un momento su botón. */
  pull(entity: EntityRecord) {
    this.game.press(entity.id);
    this.wait(() => false, 0.1);
    this.game.press(null);
  }

  /** Lo lleva con las pinzas y lo mete en otra pieza. */
  carry(entity: EntityRecord, onto: EntityRecord) {
    const [x, y, z] = onto.transform.position;
    this.grab(entity);
    expect(this.game.release([x, y + 0.2, z], onto)).toBe(true);
  }

  pourMetal(mould: EntityRecord) {
    this.wait(() => false, 0.2);
    expect(this.game.pourMetal(mould)).toBe(true);
  }

  unmould(mould: EntityRecord) {
    expect(this.wait(() => this.game.mouldOf(mould)?.ready === true, 400)).toBe(true);
    const { piece, sources } = this.game.unmould(mould)!;
    this.show(withEntities(withoutEntities(this.world, sources), [piece]));
  }

  spoon(entity: EntityRecord, name: string, grams: number) {
    const substance = SUBSTANCES.findIndex((item) => item.name === name);
    expect(this.game.spoon(entity.id, substance, grams)).toBeCloseTo(grams, 0);
  }

  restart = () => this.game.restart();
  refuel = (entity: EntityRecord) => this.game.refuel(entity.id);
  board = (entity: EntityRecord) => this.game.board(entity.id);
  drive = (forward: number, jump = false) => (this.intent = { ...STILL, forward, jump });

  play = () => this.game.setPhase('running');
  stop = () => this.game.setPhase('stopped');
  walk = (yaw: number) => (this.intent = { ...STILL, forward: 1, yaw });

  /** Espera a que algo ocurra, como mucho `seconds`. */
  wait(until: () => boolean, seconds: number): boolean {
    for (let i = 0; i < seconds * 60; i++) {
      if (until()) return true;
      this.game.advance(1 / 60, this.intent);
      this.stir();
    }
    return until();
  }

  /** Lo que alcanza el fuego empieza a usarse, como en el visor. */
  private stir() {
    const stirred = this.game.takeStirred();
    if (stirred.length === 0) return;
    const running = [...new Set([...this.world.running, ...stirred])];
    this.show({ ...this.world, running });
  }

  leave = () => this.game.dispose();
}

const GEAR = 'mechanics.gear';
const BEVEL = 'mechanics.bevel';
const PULLEY = 'mechanics.pulley';

/** Lo que hace el alumno en cada tarea, por orden. Las preguntas no cuentan. */
const solutions: Record<string, ((student: Student) => void)[]> = {
  'formula-pendulo': [
    (s) => s.play(),
    (s) => {
      for (const length of [25, 50, 100]) s.note(length, [`Barrera de ${length} cm`, 'period']);
    },
  ],
  armonicos: [
    (s) => {
      s.set(s.one('wave.string'), 18.5);
      s.wait(() => false, 4);
    },
    (s) => {
      s.set(s.one('wave.string'), 56);
      s.wait(() => false, 4);
    },
  ],
  'velocidad-sonido': [(s) => s.set(s.one('wave.tube'), 22), (s) => s.set(s.one('wave.tube'), 71)],
  'pila-casera': [
    (s) => {
      s.play();
      s.resize(s.one('separation.cell'), { left: 2 });
    },
    (s) => s.resize(s.one('separation.cell'), { left: 0, right: 6 }),
  ],
  'romper-agua': [
    (s) => {
      s.play();
      s.set(s.one('electric.supply'), 12);
    },
    (s) => s.set(s.one('separation.electrolysis'), 20),
  ],
  aguantar: [
    (s) => {
      s.turnOn(s.one('ground.press'));
      s.set(s.one('ground.press'), 201);
    },
    (s) => s.resize(s.one('ground.press'), { material: 6 }),
    (s) => s.resize(s.one('ground.press'), { way: 1 }),
  ],
  'ritmo-edificio': [
    (s) => {
      s.turnOn(s.one('ground.shaker'));
      s.set(s.one('ground.shaker'), 1);
    },
    (s) => s.set(s.one('ground.shaker'), 3.3),
  ],
  celula: [
    (s) => s.set(s.one('biology.microscope'), 1),
    (s) => {
      s.resize(s.one('biology.microscope'), { sample: 1 });
      s.set(s.one('biology.microscope'), 3);
    },
  ],
  duplicarse: [
    (s) => {
      s.turnOn(s.one('biology.dish'));
      s.set(s.one('biology.dish'), 1800);
    },
    (s) => s.resize(s.one('biology.dish'), { celsius: 4 }),
  ],
  'vida-media': [(s) => s.play(), (s) => s.wait(() => false, 105)],
  'granos-de-luz': [
    (s) => s.resize(s.one('quantum.photocell'), { light: 100 }),
    (s) => {
      s.resize(s.one('quantum.photocell'), { light: 10 });
      s.set(s.one('quantum.photocell'), 580);
    },
    (s) => {
      s.resize(s.one('quantum.photocell'), { metal: 3 });
      s.set(s.one('quantum.photocell'), 250);
    },
  ],
  'sostener-un-dron': [
    (s) => {
      s.play();
      s.fly({ climb: 1 }, () => s.riseOf('automation.autopilot') > 1.8);
    },
    (s) => s.fly({ forward: 1 }),
    (s) => s.fly({ climb: -1 }),
  ],
  'cola-de-avion': [
    (s) => {
      s.play();
      s.board(s.one('vehicle.cabin'));
      s.drive(1);
    },
    (s) => {
      s.stop();
      s.drive(0);
      s.addOn('mechanics.tail', s.one('vehicle.cabin'));
    },
    (s) => {
      s.play();
      s.board(s.one('vehicle.cabin'));
      s.drive(1);
      s.wait(() => false, 12);
      s.drive(1, true);
    },
  ],
  'parar-una-bala': [
    (s) => {
      s.play();
      s.wait(() => false, 0.5);
      s.pull(s.named('Cañón'));
    },
    (s) => {
      s.resize(s.named('Cañón'), { ammo: 3 });
      s.wait(() => false, 0.2);
      s.pull(s.named('Cañón'));
    },
    (s) => {
      s.resize(s.named('Placa'), { millimetres: 10 });
      s.wait(() => false, 0.2);
      s.pull(s.named('Cañón'));
    },
  ],
  'pendulo-bala': [
    (s) => {
      s.play();
      s.wait(() => false, 0.5);
      s.pull(s.named('Cañón'));
    },
    (s) => {
      s.add('ballistics.chronograph', [1.9, 0.98, 1.5], { anchored: true }, quatFromEuler(0, 0, 0));
      s.wait(() => false, 0.5);
      s.pull(s.named('Cañón'));
    },
    (s) => {
      s.resize(s.named('Péndulo'), { kilograms: 4 });
      s.wait(() => false, 0.5);
      s.pull(s.named('Cañón'));
    },
  ],
  aerogenerador: [
    (s) => {
      const [mill, battery] = [s.one('electric.turbine'), s.one('electric.battery')];
      s.wire(mill, '+', battery, '+');
      s.wire(battery, '-', mill, '-');
      s.play();
    },
    (s) => s.resize(s.one('electric.turbine'), { radius: 2.4 }),
    (s) => s.rules({ gusts: 1 }),
    (s) => s.rules({ gusts: 0, wind: 25 }),
  ],
  casa: [
    (s) => s.play(),
    () => {},
    (s) => {
      const [mill, board] = [s.one('electric.turbine'), s.named('Cuadro')];
      s.wire(mill, '+', board, 'wind+');
      s.wire(mill, '-', board, 'wind-');
    },
    (s) => {
      s.wait(() => false, 20);
      s.rules({ hour: 23, wind: 0 });
    },
  ],
  centrales: [
    (s) => {
      const plant = s.named('Central de agua');
      s.join('pipe', s.one('fluid.main'), plant, ['a', 'a']);
      s.join('pipe', plant, s.one('fluid.spout'), ['b', 'a']);
    },
    (s) => {
      const [plant, board] = [s.named('Central de agua'), s.named('Cuadro')];
      s.wire(plant, '+', board, 'water+');
      s.wire(plant, '-', board, 'water-');
      s.play();
    },
    (s) => {
      const [plant, board] = [s.named('Central de vapor'), s.named('Cuadro')];
      s.wire(plant, '+', board, 'steam+');
      s.wire(plant, '-', board, 'steam-');
    },
    (s) => s.set(s.named('Central de vapor'), 0),
  ],
  'bateria-de-agua': [
    (s) => s.play(),
    (s) => {
      s.wait(() => false, 15);
      s.rules({ hour: 23 });
      s.set(s.named('Central de agua'), 100);
    },
    (s) => s.set(s.named('Central de agua'), 50),
  ],
  'barrera-sonido': [
    (s) => s.launch(),
    (s) => {
      s.turnOff();
      s.rules({ air: 0 });
      s.launch();
    },
  ],
  cortafuegos: [
    (s) => s.turnOn(s.one('ballistics.fireTest')),
    (s) => s.resize(s.one('ballistics.fireTest'), { lining: 3, millimetres: 30 }),
  ],
  boyle: [
    (s) => {
      s.play();
      s.set(s.one('gas.syringe'), 25);
    },
    (s) => {
      for (const percent of [20, 40, 60, 100]) {
        s.set(s.one('gas.syringe'), percent);
        s.wait(() => false, 15);
        s.note(['Jeringa', 'volume'], ['Jeringa', 'pressure']);
      }
    },
  ],
  'hervir-frio': [
    (s) => {
      s.play();
      s.set(s.one('gas.belljar'), 1);
    },
    (s) => void s.wait(() => false, 60),
  ],
  'corriente-iman': [
    (s) => {
      s.play();
      s.set(s.one('electric.supply'), 1);
    },
    (s) => s.set(s.one('electric.supply'), 5),
  ],
  'motor-casero': [
    (s) => s.play(),
    (s) => {
      s.stop();
      const [magnet, rotor] = [s.named('Imán suelto'), s.named('Rotor')];
      const [, y, z] = magnet.transform.position;
      s.moveTo(magnet, [rotor.transform.position[0] + 0.075, y, z]);
      s.play();
    },
    (s) => s.set(s.one('electric.supply'), 12),
  ],
  'ohm-medido': [
    (s) => {
      const [volts, load] = [s.named('Voltímetro'), s.named('Resistencia misteriosa')];
      s.wire(volts, 'a', load, 'a');
      s.wire(volts, 'b', load, 'b');
      s.play();
    },
    (s) => {
      for (const voltage of [5, 12, 24]) {
        s.set(s.one('electric.supply'), voltage);
        s.wait(() => false, 1);
        s.note(['Voltímetro', 'voltage'], ['Amperímetro', 'current']);
      }
    },
  ],
  orbita: [
    (s) => s.turnOn(s.one('astronomy.table')),
    (s) => s.relaunch('Tierra', { speed: 100 }),
    (s) => s.relaunch('Tierra', { speed: 70 }),
  ],
  kepler: [
    (s) => s.turnOn(s.one('astronomy.table')),
    (s) => {
      s.turnOff();
      const [table, star] = [s.one('astronomy.table'), s.named('Sol')];
      const [x, y, z] = star.transform.position;
      const far = (598.4 / table.params.span!) * table.params.radius!;
      const height = y - star.params.radius! + s.named('Lejos').params.radius!;
      s.moveTo(s.named('Lejos'), [x - far * Math.SQRT1_2, height, z - far * Math.SQRT1_2]);
      s.turnOn(table);
    },
    (s) => s.relaunch('Sol', { mass: 4 }),
  ],
  escape: [(s) => s.turnOn(s.one('astronomy.table')), (s) => s.relaunch('Viajero', { speed: 142 })],
  fases: [
    (s) => s.turnOn(s.one('astronomy.table')),
    () => {},
    (s) => s.relaunch('Luna', { tilt: 0 }),
  ],
  telescopios: [
    (s) => s.aim('Saturno', { tube: 'achromat', aperture: 70, focal: 700, air: 0 }),
    (s) => s.aim('Saturno', { eyepiece: 4, barlow: 3 }),
    (s) => s.aim('Saturno', { eyepiece: 6, barlow: 1 }),
    (s) => s.aim('Saturno', { tube: 'newton', aperture: 200, focal: 1200 }),
    (s) => s.aim('Galaxia de Andrómeda', { sky: 2 }),
    (s) => s.aim('Galaxia de Andrómeda', { sky: 0, eyepiece: 32 }),
  ],
  caida: [
    (s) => s.play(),
    (s) => {
      s.stop();
      s.gravity(1.62);
    },
    (s) => s.play(),
  ],
  rozamiento: [
    (s) => s.play(),
    (s) => {
      s.stop();
      s.remake(s.named('Madera'), 'rubber');
      s.remake(s.named('Plástico'), 'rubber');
      s.play();
    },
  ],
  pendulo: [
    (s) => s.play(),
    (s) => {
      s.stop();
      s.gravity(1.62);
      s.play();
    },
  ],
  'primera-maquina': [
    (s) => s.placeOnFloor('motor.electric', 2, 2),
    (s) => s.placeOn(GEAR, s.one('motor.electric'), 0.4),
    (s) => s.play(),
    (s) => {
      s.stop();
      s.resize(s.one('motor.electric'), { speed: 120 });
      s.play();
    },
    (s) => {
      s.stop();
      s.turnOn(s.one('motor.electric'));
    },
  ],
  engranajes: [
    // A ojo: algo más abajo que el otro.
    (s) => s.placeOn(GEAR, s.one('mechanics.axle'), 0.42),
    (s) => s.resize(s.one(GEAR, 1), { teeth: 32 }),
    (s) => s.play(),
    (s) => {
      s.stop();
      s.resize(s.one(GEAR, 0), { teeth: 32 });
      s.resize(s.one(GEAR, 1), { teeth: 16 });
      s.play();
    },
  ],
  correas: [
    (s) => s.join('belt', s.one(PULLEY, 0), s.one(PULLEY, 1)),
    (s) => s.play(),
    (s) => {
      s.stop();
      s.resize(s.one(PULLEY, 1), { radius: 0.6 });
      s.play();
    },
  ],
  atasco: [
    (s) => s.play(),
    (s) => {
      s.stop();
      s.remove(s.named('Poste'));
      s.play();
    },
    (s) => {
      s.stop();
      s.join('belt', s.one(PULLEY, 1), s.one(PULLEY, 3));
      s.play();
    },
    (s) => {
      s.stop();
      s.resize(s.one(PULLEY, 3), { radius: 0.4 });
      s.play();
    },
  ],
  mundos: [
    (s) => s.play(),
    (s) => {
      s.stop();
      s.rules({ air: 0 });
      s.play();
    },
    (s) => {
      s.stop();
      s.rules(PLACES.find(({ name }) => name === 'Marte')!.rules);
      s.play();
    },
  ],
  esquina: [
    (s) => s.place(BEVEL, s.along(s.named('Eje tumbado'), 2)),
    (s) => s.play(),
    (s) => {
      s.stop();
      s.remove(s.one(BEVEL, 1));
      s.resize(s.one(BEVEL), { teeth: 32 });
      s.place(BEVEL, s.along(s.named('Eje tumbado'), 2.3));
      s.play();
    },
  ],
  servo: [
    (s) => {
      s.play();
      s.set(s.one('motor.servo'), 90);
    },
    (s) => {
      s.stop();
      s.adjust('hinge', { to: 45 });
      s.play();
    },
  ],
  polipasto: [
    (s) => s.play(),
    (s) => {
      s.stop();
      s.cut(s.one('mechanics.drum'), s.named('Asa'));
      s.tie(s.one('mechanics.drum'), s.one(PULLEY), s.named('Viga'), [0.135, -0.05, 0]);
    },
    (s) => s.play(),
  ],
  reactividad: [
    (s) => {
      s.play();
      for (const i of [0, 1, 2]) s.set(s.one('chemistry.burette', i), 100);
    },
    // Solo hay que esperar.
    () => {},
    (s) => {
      s.stop();
      s.resize(s.named('Bureta del cinc'), { substance: 5 });
      s.play();
    },
  ],
  palanca: [
    (s) => s.play(),
    (s) => {
      s.stop();
      s.slide(s.named('Ligera'), 3.85);
      s.play();
    },
  ],
  muelle: [
    (s) => s.play(),
    (s) => {
      s.stop();
      s.adjust('spring', { stiffness: 2000 });
      s.play();
    },
    (s) => {
      s.stop();
      s.adjust('spring', { damping: 10 });
      s.play();
    },
  ],
  circuito: [
    (s) => {
      const [battery, toggle, bulb] = [
        s.one('electric.battery'),
        s.one('electric.switch'),
        s.one('electric.bulb'),
      ];
      s.wire(battery, '+', toggle, 'a');
      s.wire(toggle, 'b', bulb, 'a');
      s.wire(bulb, 'b', battery, '-');
    },
    (s) => {
      s.play();
      s.set(s.one('electric.switch'), 1);
    },
    (s) => {
      s.stop();
      s.placeOnFloor('electric.bulb', 2, 0.8);
      const [first, second] = [s.one('electric.bulb', 0), s.one('electric.bulb', 1)];
      s.wire(first, 'a', second, 'a');
      s.wire(first, 'b', second, 'b');
      s.play();
    },
  ],
  led: [
    (s) => {
      s.play();
      s.set(s.one('electric.switch'), 1);
    },
    (s) => {
      s.stop();
      const [battery, led] = [s.one('electric.battery'), s.one('electronic.led')];
      s.cut(led, battery);
      s.placeOnFloor('electric.resistor', 1.4, 2);
      s.wire(led, '-', s.one('electric.resistor'), 'a');
      s.wire(s.one('electric.resistor'), 'b', battery, '-');
    },
    (s) => s.play(),
    (s) => {
      s.stop();
      s.resize(s.one('electric.resistor'), { resistance: 20 });
      s.play();
    },
  ],
  puerta: [
    (s) => {
      const [battery, sensor, receiver] = [
        s.one('electric.battery'),
        s.one('automation.presence'),
        s.one('automation.receiver'),
      ];
      s.wire(battery, '+', sensor, 'a');
      s.wire(sensor, 'b', receiver, 'a');
      s.wire(receiver, 'b', battery, '-');
    },
    (s) => {
      s.play();
      s.walk(degToRad(180));
    },
  ],
  fusible: [
    (s) => s.play(),
    (s) => {
      s.stop();
      s.wire(s.one('electric.bulb'), 'a', s.one('electric.bulb'), 'b');
      s.play();
    },
    (s) => {
      s.stop();
      s.cut(s.one('electric.bulb'), s.one('electric.bulb'));
      s.play();
    },
  ],
  alterna: [
    (s) => {
      s.wire(s.one('electric.alternator'), 'a', s.one('electric.bulb'), 'a');
      s.wire(s.one('electric.alternator'), 'b', s.one('electric.bulb'), 'b');
    },
    (s) => s.play(),
    (s) => s.set(s.one('electric.alternator'), 5),
  ],
  rectificar: [
    (s) => {
      s.wire(s.one('electric.alternator'), 'a', s.one('electronic.diode'), '+');
      s.wire(s.one('electronic.diode'), '-', s.one('electric.bulb'), 'a');
    },
    (s) => s.play(),
    (s) => {
      s.stop();
      s.wire(s.one('electronic.capacitor'), '+', s.one('electric.bulb'), 'a');
      s.wire(s.one('electronic.capacitor'), '-', s.one('electric.bulb'), 'b');
      s.play();
    },
  ],
  escalera: [
    (s) => {
      const [button, board] = [s.one('automation.button'), s.one('automation.controller')];
      s.wire(s.one('electric.battery'), '+', button, 'a');
      s.wire(button, 'b', board, 'E1');
      s.wire(board, 'S1', s.one('electric.bulb'), 'a');
    },
    (s) => {
      s.play();
      s.hold(s.one('automation.button'));
    },
    (s) => {
      s.hold(null);
      s.program(s.one('automation.controller'), { mode: 'hold', seconds: 5 });
      s.tap(s.one('automation.button'));
    },
    (s) => {
      s.wait(() => false, 6);
      s.program(s.one('automation.controller'), { mode: 'toggle' });
      s.tap(s.one('automation.button'));
    },
  ],
  'vasos-comunicantes': [
    (s) => s.join('pipe', s.one('fluid.tank', 0), s.one('fluid.tank', 1), ['abajo', 'abajo']),
    (s) => s.play(),
    (s) => {
      s.stop();
      s.raise(s.one('fluid.tank', 1), 0.3);
      s.play();
    },
  ],
  bomba: [
    (s) => {
      const [well, tower] = [s.named('Pozo'), s.named('Depósito alto')];
      s.join('pipe', well, s.one('fluid.pump'), ['abajo', 'a']);
      s.join('pipe', s.one('fluid.pump'), tower, ['b', 'arriba']);
    },
    (s) => s.play(),
    (s) => {
      const trial = (pressure: number) => {
        s.stop();
        s.resize(s.one('fluid.pump'), { pressure });
        s.play();
      };
      trial(0.2);
      // Con esa presión no llega ni una gota.
      const tower = s.named('Depósito alto');
      expect(s.wait(() => s.context.lab.levelOf(tower) > 0, 20)).toBe(false);
      trial(0.4);
    },
  ],
  gato: [
    (s) => {
      s.join('pipe', s.one('fluid.main'), s.one('fluid.valve'), ['a', 'a']);
      s.join('pipe', s.one('fluid.valve'), s.one('fluid.cylinder'), ['b', 'a']);
    },
    (s) => s.play(),
    (s) => {
      s.stop();
      s.resize(s.one('fluid.cylinder'), { radius: 0.1 });
      s.play();
    },
  ],
  flotar: [
    (s) => s.play(),
    (s) => {
      s.stop();
      const [x, y, z] = [2.7, 0.03 + 0.8 * 0.97, 1.8];
      const seen = s.look([x, y + 1, z], [0, -1, 0])!;
      expect(seen.point[1]).toBeCloseTo(y, 3);
      s.place('fluid.hull', seen);
      s.play();
    },
    (s) => {
      s.stop();
      s.resize(s.one('fluid.hull'), { wall: 25 });
      s.play();
    },
  ],
  sol: [
    (s) => {
      const [panel, bulb] = [s.one('electric.solar'), s.one('electric.bulb')];
      s.wire(panel, '+', bulb, 'a');
      s.wire(bulb, 'b', panel, '-');
      s.play();
    },
    (s) => s.rules({ sun: 0 }),
    (s) => {
      s.stop();
      s.rules({ sun: 1000 });
      const [battery, bulb] = [s.one('electric.battery'), s.one('electric.bulb')];
      s.wire(battery, '+', bulb, 'a');
      s.wire(bulb, 'b', battery, '-');
      s.play();
    },
    (s) => s.rules({ sun: 0 }),
  ],
  viento: [
    (s) => {
      s.play();
      s.rules({ wind: 2.5 });
    },
    (s) => s.rules({ wind: 5 }),
  ],
  reflejo: [
    (s) => {
      s.placeOnFloor('optics.mirror', 1.5, 1);
      s.turn(s.one('optics.mirror'), 45);
    },
    (s) => s.play(),
  ],
  foco: [
    (s) => s.placeOnFloor('optics.converging', 0.8, 2),
    (s) => s.slide(s.named('Pantalla'), 1.625),
    (s) => {
      s.resize(s.one('optics.converging'), { focal: 0.4 });
      s.slide(s.named('Pantalla'), 1.225);
    },
  ],
  arcoiris: [
    (s) => s.placeOnFloor('optics.prism', 0.8, 3),
    (s) => s.remake(s.one('optics.prism'), 'glass'),
  ],
  'reto-diana': [
    (s) => {
      s.placeOnFloor('optics.mirror', 0.9, 1);
      s.turn(s.one('optics.mirror'), 45);
      s.placeOnFloor('optics.mirror', 0.9, 3);
      s.turn(s.one('optics.mirror', 1), 45);
    },
  ],
  'reto-reductora': [
    (s) => {
      s.placeOn(PULLEY, s.named('Motor'), 0.5);
      s.resize(s.one(PULLEY), { radius: 0.1 });
      s.placeOn(PULLEY, s.named('Eje lento'), s.one(PULLEY).transform.position[1]);
      s.resize(s.one(PULLEY, 1), { radius: 0.6 });
      s.join('belt', s.one(PULLEY, 0), s.one(PULLEY, 1));
      s.play();
    },
  ],
  'reto-carguero': [
    (s) => {
      const [x, , z] = s.one('fluid.pool').transform.position;
      s.place('fluid.hull', s.look([x, 2, z], [0, -1, 0])!);
      const hull = s.one('fluid.hull');
      s.resize(hull, { width: 1.1, depth: 0.8, height: 0.5, wall: 4 });
      const load = s.named('Carga');
      s.moveTo(load, [x, s.one('fluid.hull').transform.position[1], z]);
      s.play();
    },
  ],
  'reto-brisa': [
    (s) => {
      const facing = quatFromEuler(Math.PI / 2, 0, 0);
      s.add('motor.electric', [2, 2.4, 1.77], { anchored: true }, facing);
      s.add('mechanics.blades', [2, 2.4, 2.05], { params: { radius: 2 } }, facing);
      const motor = s.one('motor.electric');
      s.join('hinge', s.one('mechanics.blades'), motor);
      s.wire(motor, '+', s.named('Farola'), 'a');
      s.wire(s.named('Farola'), 'b', motor, '-');
      s.rules({ wind: 4 });
      s.play();
    },
  ],
  'reto-noche': [
    (s) => {
      const board = s.named('Cuadro');
      const feed = (type: string, port: string, at: readonly Vec3[]) =>
        at.forEach((position, i) => {
          s.add(type, position, { anchored: true }, quatFromEuler(0, 0, 0));
          const source = s.one(type, i);
          s.wire(source, '+', board, `${port}+`);
          s.wire(source, '-', board, `${port}-`);
        });
      feed('electric.turbine', 'wind', [
        [24, 2, 15],
        [32, 2, 15],
      ]);
      feed('electric.solar', 'sun', [
        [27, 0.1, 22],
        [28, 0.1, 22],
        [29, 0.1, 22],
      ]);
      s.play();
      s.live(210);
    },
  ],
  'reto-ahorro': [
    (s) => {
      s.resize(s.one('mechanics.drum'), { radius: 0.06 });
      s.play();
    },
  ],
  contrapeso: [
    (s) => s.play(),
    (s) => {
      s.stop();
      s.rules(PLACES.find(({ name }) => name === 'Luna')!.rules);
      s.play();
    },
  ],
  central: [
    (s) => {
      s.join('pipe', s.one('fluid.main'), s.one('fluid.turbine'), ['a', 'a']);
      s.join('pipe', s.one('fluid.turbine'), s.one('fluid.spout'), ['b', 'a']);
    },
    (s) => s.play(),
    (s) => {
      s.stop();
      s.join('belt', s.one(PULLEY, 0), s.one(PULLEY, 1));
      s.play();
    },
  ],
  gasolina: [
    (s) => s.play(),
    (s) => s.set(s.one('motor.combustion'), 100),
    (s) => {
      s.stop();
      s.rules(PLACES.find(({ name }) => name === 'Luna')!.rules);
      s.play();
    },
  ],
  'cuatro-tiempos': [
    (s) => s.play(),
    (s) => s.set(s.one('motor.cutaway'), 10),
    (s) => {
      s.stop();
      s.placeOn('mechanics.wheel', s.one('motor.cutaway'), 1.2);
      s.play();
    },
  ],
  consumo: [
    (s) => s.refuel(s.one('motor.combustion')),
    (s) => {
      s.turnOn(s.one('vehicle.kart'));
      expect(s.board(s.one('vehicle.kart'))).toBe(true);
      s.drive(1);
    },
    (s) => {
      const car = s.one('vehicle.kart').id;
      s.wait(() => s.context.lab.vehicleOf(car)!.distance > 20, 20);
      s.drive(0, true);
    },
  ],
  equilibrio: [
    (s) => s.play(),
    (s) => {
      s.stop();
      s.redraw(
        s.named('Grúa'),
        [
          [0, 0.3],
          [0.35, 0.3],
          [0.35, 0.2],
          [0.15, 0.2],
          [0.15, -0.2],
          [0.6, -0.2],
          [0.6, -0.3],
          [0, -0.3],
        ],
        'profile',
      );
      s.play();
    },
  ],
  inercia: [
    (s) => s.play(),
    (s) => {
      s.stop();
      s.redraw(
        s.named('Aro'),
        [
          [0, -0.05],
          [0.2, -0.05],
          [0.2, 0.05],
          [0, 0.05],
        ],
        'turned',
      );
      s.play();
    },
  ],
  nublado: [(s) => s.play(), (s) => s.rules({ clouds: 1 }), (s) => s.rules({ wind: 5 })],
  calor: [
    (s) => {
      s.play();
      s.wait(() => false, 30);
    },
    (s) => {
      s.carry(s.named('Cubo de cobre'), s.one('chemistry.beaker'));
      s.wait(() => false, 30);
    },
  ],
  fundir: [
    (s) => {
      s.resize(s.one('chemistry.furnace'), { target: 1000 });
      s.play();
    },
    (s) => s.wait(() => (s.context.lab.meltOf(s.named('Estaño'))?.melted ?? 0) >= 1, 400),
    (s) => {
      s.set(s.one('chemistry.furnace'), 1);
      s.grab(s.named('Crisol'));
      s.pourMetal(s.one('chemistry.mould'));
    },
    (s) => s.unmould(s.one('chemistry.mould')),
  ],
  extintores: [
    (s) => {
      s.play();
      s.torch(s.named('Madera'));
    },
    (s) => s.spray(s.named('Madera'), 1),
    (s) => {
      s.torch(s.one('fuel.can'));
      s.spray(s.one('fuel.can'), 1);
    },
    (s) => {
      s.restart();
      s.torch(s.one('fuel.can'));
      s.spray(s.one('fuel.can'), 0);
    },
    (s) => s.spray(s.one('motor.electric'), 1),
  ],
  'cortar-y-soldar': [
    (s) => {
      s.play();
      s.flame(0, [[0, 1.2, -1]], 25);
    },
    (s) => {
      const edge: Vec3 = [-0.098, 1.2, -1];
      const across = Array.from({ length: 90 }, (_, i): Vec3 => [-0.098 + i * 0.0023, 1.2, -1]);
      s.flame(1, [edge], 8);
      s.flame(1, across, 0.2);
    },
    (s) => s.flame(1, [[1.2, 1.106, -1]], 60),
  ],
  globo: [
    (s) => {
      s.play();
      s.wait(() => false, 0.1);
      s.spoon(s.one('chemistry.erlenmeyer'), 'Bicarbonato', 10);
    },
    (s) => s.spoon(s.one('chemistry.erlenmeyer'), 'Bicarbonato', 60),
    (s) => {
      s.stop();
      s.resize(s.one('chemistry.erlenmeyer'), { concentration: 2 });
      s.play();
      s.wait(() => false, 0.1);
      s.spoon(s.one('chemistry.erlenmeyer'), 'Bicarbonato', 100);
    },
  ],
  despegar: [
    (s) => s.play(),
    (s) => {
      s.stop();
      s.resize(s.one('motor.rocket'), { thrust: 90 });
      s.play();
    },
    (s) => {
      s.stop();
      s.resize(s.one('motor.rocket'), { thrust: 400 });
      s.play();
    },
    (s) => {
      s.stop();
      s.rules(PLACES.find(({ name }) => name === 'Luna')!.rules);
      s.play();
    },
  ],
  hervir: [
    (s) => s.join('cord', s.one('electric.outlet'), s.one('chemistry.heater'), ['+', '+']),
    (s) => s.play(),
    // Solo hay que esperar.
    () => {},
  ],
  neutralizar: [
    (s) => {
      s.play();
      s.set(s.one('chemistry.burette'), 100);
    },
    (s) => {
      const beaker = s.one('chemistry.beaker');
      s.wait(() => s.context.lab.mixtureOf(beaker)!.reading.ph > 7, 60);
      s.set(s.one('chemistry.burette'), 0);
    },
  ],
};

describe('lecciones', () => {
  it.each(lessons.map((lesson) => [lesson.title, lesson] as const))(
    '«%s» se puede completar, y cada paso espera a que se haga',
    async (_, lesson) => {
      const student = await Student.start(lesson);
      const tasks = lesson.steps.filter((step) => step.kind === 'task');
      expect(solutions[lesson.id]).toHaveLength(tasks.length);
      // Un rato sin hacer nada no completa nada.
      expect(student.wait(() => tasks[0]!.done(student.context), 1)).toBe(false);
      tasks.forEach((task, i) => {
        expect(task.done(student.context), `ya estaba hecho: ${task.text}`).toBe(false);
        solutions[lesson.id]![i]!(student);
        const done = student.wait(() => task.done(student.context), 45);
        expect(done, `no se completa: ${task.text}`).toBe(true);
        const [made, total] = task.progress?.(student.context) ?? [1, 1];
        expect(made).toBe(total);
      });
      student.leave();
    },
    // Una dura un día entero, aunque sea corto.
    120_000,
  );

  it('se guardan y se vuelven a abrir como cualquier laboratorio', () => {
    for (const lesson of lessons) {
      const world = createLessonWorld(lesson);
      // Al guardar, −0 pasa a 0: es el mismo número, pero toEqual los distingue.
      const saved: unknown = JSON.parse(JSON.stringify(world));
      expect(parseLab(serializeLab(world, 1)).world).toEqual(saved);
      expect(lessonOf(world.id)).toBe(lesson);
    }
    expect(new Set(lessons.map(({ id }) => id)).size).toBe(lessons.length);
  });

  it('están bien escritas: respuestas que existen y textos que caben', () => {
    for (const { steps, category } of lessons) {
      expect(categories.some(({ id }) => id === category)).toBe(true);
      for (const step of steps) {
        expect(step.text.length).toBeLessThan(200);
        expect(step.note.length).toBeLessThan(230);
        if (step.kind === 'question' && step.answer !== undefined) {
          expect(step.options[step.answer]).toBeDefined();
        }
      }
    }
  });
});

it('subir una carga gasta lo que cuesta subirla más lo que pierde el motor', async () => {
  const student = await Student.start(lessons.find(({ id }) => id === 'reto-ahorro')!);
  student.resize(student.one('mechanics.drum'), { radius: 0.06 });
  student.play();
  const load = student.named('Carga');
  const from = load.transform.position[1];
  const up = () => student.context.lab.poseOf(load.id)!.position[1] - from;
  expect(student.wait(() => up() >= 1, 20)).toBe(true);
  const battery = student.named('Batería');
  const { capacity, voltage } = battery.params;
  const spent =
    (1 - student.context.lab.readingOf(battery.id)!.charge!) * capacity! * 3600 * voltage!;
  // 490 J de trabajo, y el motor pierde el 29 %: lo que su par tiene que esforzarse.
  const work = 50 * 9.81;
  expect(spent).toBeGreaterThan(work / (1 - (work * 0.06) / 100));
  expect(spent).toBeLessThan(work * 1.6);
  student.leave();
});
