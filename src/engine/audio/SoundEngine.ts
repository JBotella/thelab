import { explosion, gunshot, powerOf, type BlastKind } from './blasts';
import { knock, type Knock } from './wooden';
import { echoOf, ROOMS, type Space } from './rooms';

/** Desde dónde se oye un estampido. */
export interface Heard {
  /** m */
  readonly away: number;
  readonly space: Space;
  /** Hay paredes por medio. */
  readonly isWalled: boolean;
}

/** Sonidos sueltos de la interfaz y del taller. */
export type Effect = 'ignition' | 'place' | 'remove' | 'link' | 'toggle' | 'adjust';

/** A qué suena un golpe: depende de lo que choca. */
export type Timbre = 'metal' | 'wood' | 'plastic' | 'glass' | 'soft' | 'hard';

export interface Volumes {
  /** De 0 a 1. */
  readonly volume: number;
  readonly machineVolume: number;
  readonly interfaceVolume: number;
  readonly muted: boolean;
}

/** Segundos que tarda un volumen o un tono en llegar a lo pedido: sin chasquidos. */
const SMOOTHING = 0.08;
/** Notas a la vez, como mucho. */
const MAX_TONES = 6;
/** s entre dos roces de un mando. */
const ADJUST_GAP = 0.09;
/** Hz que se oyen de un cohete por el aire, y solo por lo que tiembla el asiento. */
const ROAR = 520;
const THROUGH_SEAT = 110;
/** Hz por encima de los que el zumbido de los motores se apaga. */
const HUM_CUTOFF = 700;
/** Hz que deja pasar el escape de un motor de gasolina casi parado. */
const MUFFLED = 300;
/** Estampidos ya calculados que se guardan. */
const MOST_REPORTS = 40;

/**
 * Todo el sonido del juego, sintetizado con Web Audio: no hay archivos que descargar. El navegador
 * no deja sonar nada hasta que el jugador toca algo; `wake` lo arranca entonces.
 */
export class SoundEngine {
  private context: AudioContext | null = null;
  private master!: GainNode;
  private machines!: GainNode;
  private interface!: GainNode;
  /** Los estampidos, con un limitador: así pegan fuerte sin saturar los altavoces. */
  private blasts!: DynamicsCompressorNode;
  private readonly reports = new Map<string, AudioBuffer>();
  private readonly rooms = new Map<Space, ConvolverNode>();
  private noise!: AudioBuffer;
  private hum!: { low: OscillatorNode; high: OscillatorNode; gain: GainNode };
  private engine!: { beats: OscillatorNode[]; muffler: BiquadFilterNode; gain: GainNode };
  private weather!: { rain: GainNode; wind: GainNode; gust: BiquadFilterNode };
  private whine!: { gain: GainNode; tones: readonly OscillatorNode[] };
  private rocket!: { gain: GainNode; filter: BiquadFilterNode };
  private boil!: { readonly roll: GainNode; readonly simmer: GainNode };
  private timber!: {
    readonly slips: OscillatorNode;
    readonly creak: GainNode;
    readonly swish: GainNode;
    readonly air: BiquadFilterNode;
  };
  private arc!: { readonly buzz: OscillatorNode; readonly gain: GainNode };
  private airstream!: { gain: GainNode; filter: BiquadFilterNode };
  private readonly tones = new Map<string, { oscillator: OscillatorNode; gain: GainNode }>();
  /** Cuándo sonó el último roce de un mando. */
  private adjusted = 0;
  private volumes: Volumes = { volume: 1, machineVolume: 1, interfaceVolume: 1, muted: false };

  /** Llamar desde un gesto del jugador: un clic o una tecla. */
  wake(): void {
    if (typeof AudioContext === 'undefined') return;
    if (!this.context) this.build(new AudioContext());
    if (this.context!.state === 'suspended') void this.context!.resume();
  }

  setVolumes(volumes: Volumes): void {
    this.volumes = volumes;
    if (!this.context) return;
    const { volume, machineVolume, interfaceVolume, muted } = volumes;
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(muted ? 0 : volume, now, SMOOTHING);
    this.machines.gain.setTargetAtTime(machineVolume, now, SMOOTHING);
    this.interface.gain.setTargetAtTime(interfaceVolume, now, SMOOTHING);
  }

  /** Zumbido de los motores en marcha: `loudness` de 0 a 1 y su tono en Hz. */
  setMachines(loudness: number, pitch: number): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    const { low, high, gain } = this.hum;
    low.frequency.setTargetAtTime(pitch, now, SMOOTHING);
    high.frequency.setTargetAtTime(pitch * 2.01, now, SMOOTHING);
    gain.gain.setTargetAtTime(Math.min(loudness, 1) * 0.3, now, SMOOTHING);
  }

  /** Explosiones de los motores de gasolina: `loudness` de 0 a 1 y cuántas por segundo. */
  setEngines(loudness: number, rate: number): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    this.engine.beats.forEach((beat, i) =>
      beat.frequency.setTargetAtTime(i === 0 ? rate : rate / 2, now, SMOOTHING),
    );
    // Deprisa, el escape deja pasar más agudos.
    this.engine.muffler.frequency.setTargetAtTime(MUFFLED + rate * 9, now, SMOOTHING);
    this.engine.gain.gain.setTargetAtTime(Math.min(loudness, 1) * 0.8, now, SMOOTHING);
  }

  /**
   * Rugido de los cohetes encendidos, de 0 a 1. `muffled`: cuánto de él ya no llega por el aire,
   * porque quien escucha va por delante de su sonido.
   */
  setRockets(loudness: number, muffled = 0): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    const { gain, filter } = this.rocket;
    gain.gain.setTargetAtTime(Math.min(loudness, 1) * 1.4 * (1 - 0.75 * muffled), now, SMOOTHING);
    filter.frequency.setTargetAtTime(ROAR + (THROUGH_SEAT - ROAR) * muffled, now, SMOOTHING);
  }

  /** Silbido de los motores a reacción, de 0 a 1, y sus Hz. Suave: a tope cansaría. */
  setWhine(loudness: number, pitch: number): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    this.whine.gain.gain.setTargetAtTime(Math.min(loudness, 1) * 0.05, now, SMOOTHING);
    this.whine.tones.forEach((tone, i) =>
      tone.frequency.setTargetAtTime(pitch * (i === 0 ? 1 : 1.51), now, SMOOTHING),
    );
  }

  /** El aire contra quien viaja deprisa, de 0 a 1, y lo revuelto que va. */
  setAirstream(loudness: number, rough: number): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    const flutter = 1 - rough * 0.35 * Math.random();
    this.airstream.gain.gain.setTargetAtTime(loudness * flutter * 0.5, now, SMOOTHING);
    this.airstream.filter.frequency.setTargetAtTime(400 + 1100 * loudness, now, SMOOTHING);
  }

  /** Chispas de una bobina, de 0 a 1, y cuántas saltan por segundo, en Hz: esa es la nota. */
  setArc(loudness: number, pitch: number): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    const { buzz, gain } = this.arc;
    if (loudness > 0) buzz.frequency.setValueAtTime(pitch, now);
    // Cada chispa es un estallido distinto.
    const uneven = 0.8 + 0.2 * Math.random();
    gain.gain.setTargetAtTime(Math.min(1, loudness) * uneven * 0.16, now, 0.012);
  }

  /**
   * Una viga grande que gira en su eje: `creak`, de 0 a 1, lo que cruje; `slips`, los tirones que da
   * por segundo; `swish`, de 0 a 1, el aire que corta su punta.
   */
  setTimber(creak: number, slips: number, swish: number): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    const { timber } = this;
    // La madera no cruje dos veces igual.
    const uneven = 0.55 + 0.45 * Math.random();
    if (creak > 0)
      timber.slips.frequency.setTargetAtTime(slips * (0.8 + 0.4 * Math.random()), now, 0.03);
    timber.creak.gain.setTargetAtTime(Math.min(1, creak) * uneven * 0.3, now, 0.03);
    timber.swish.gain.setTargetAtTime(Math.min(1, swish) * 0.6, now, 0.04);
    timber.air.frequency.setTargetAtTime(260 + 900 * Math.min(1, swish), now, 0.04);
  }

  /** Un golpe de la catapulta. `reach`: m a los que se oye a la mitad. */
  knock(kind: Knock, level: number, reach: number, place: Heard): void {
    this.report(`knock ${kind}`, (rate) => knock(rate, kind), level, { ...place, reach });
  }

  /** Líquidos que hierven, de 0 a 1: a borbotones, y el siseo de cuando están a punto. */
  setBoil(rolling: number, simmer: number): void {
    const context = this.context;
    if (!context) return;
    const now = context.currentTime;
    // Va a golpes: nunca es un ruido liso.
    const heave = 0.65 + 0.35 * Math.random();
    this.boil.roll.gain.setTargetAtTime(Math.min(1, rolling) * heave * 0.55, now, 0.06);
    this.boil.simmer.gain.setTargetAtTime(
      Math.min(1, simmer + rolling * 0.5) * 0.035 * heave,
      now,
      0.12,
    );
  }

  /** Una burbuja que revienta: un «blup» que sube de tono, más grave cuanto más grande. */
  bubble(level: number, size: number): void {
    const context = this.context;
    if (!context || context.state !== 'running' || level < 0.01) return;
    const now = context.currentTime + Math.random() * 0.1;
    const pitch = 1100 - 780 * size;
    const long = 0.03 + 0.05 * size;
    this.tone('sine', pitch, pitch * 1.9, now, long, level * 0.22, this.machines);
    this.burst(now + long * 0.7, 0.012, pitch * 2.4, level * 0.12, this.machines);
  }

  /** Lluvia y viento de fondo, de 0 a 1. */
  setWeather(rain: number, wind: number): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    // Las rachas suben y bajan solas.
    const gust = 0.75 + 0.25 * Math.sin(now * 0.7) * Math.sin(now * 0.23 + 1);
    this.weather.rain.gain.setTargetAtTime(rain * 0.35, now, 0.3);
    this.weather.wind.gain.setTargetAtTime(wind * gust * 0.7, now, 0.3);
    this.weather.gust.frequency.setTargetAtTime(220 + 500 * wind * gust, now, 0.3);
  }

  /** Notas puras que se oyen ahora: Pa de cada una donde está el jugador. */
  setTones(tones: readonly { readonly id: string; frequency: number; peak: number }[]): void {
    const context = this.context;
    if (!context) return;
    const now = context.currentTime;
    const loudest = [...tones].sort((a, b) => b.peak - a.peak).slice(0, MAX_TONES);
    for (const [id, { oscillator, gain }] of this.tones) {
      if (loudest.some((tone) => tone.id === id)) continue;
      gain.gain.setTargetAtTime(0, now, 0.02);
      oscillator.stop(now + 0.2);
      this.tones.delete(id);
    }
    for (const { id, frequency, peak } of loudest) {
      let voice = this.tones.get(id);
      if (!voice) {
        const [oscillator, gain] = [context.createOscillator(), context.createGain()];
        gain.gain.value = 0;
        oscillator.frequency.value = frequency;
        oscillator.connect(gain).connect(this.machines);
        oscillator.start();
        voice = { oscillator, gain };
        this.tones.set(id, voice);
      }
      // Los agudos molestan mucho más: se bajan.
      const soft = Math.min(1, 700 / Math.max(frequency, 1));
      voice.oscillator.frequency.setTargetAtTime(frequency, now, 0.015);
      voice.gain.gain.setTargetAtTime(Math.min(0.22, peak * 0.7) * soft, now, 0.02);
    }
  }

  play(effect: Effect): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    const now = context.currentTime;
    switch (effect) {
      // El motor de arranque da unas vueltas hasta que prende.
      case 'ignition':
        for (let i = 0; i < 4; i++) {
          this.tone('sawtooth', 95 + i * 8, 70 + i * 8, now + i * 0.11, 0.1, 0.22, this.machines);
          this.burst(now + i * 0.11, 0.06, 900, 0.25, this.machines);
        }
        this.burst(now + 0.46, 0.28, 160, 1, this.machines);
        break;
      case 'place':
        this.tone('sine', 170, 60, now, 0.14, 0.5);
        this.burst(now, 0.04, 900, 0.25);
        break;
      case 'remove':
        this.tone('triangle', 320, 110, now, 0.16, 0.3);
        break;
      case 'link':
        this.tone('sine', 660, 660, now, 0.07, 0.22);
        this.tone('sine', 990, 990, now + 0.06, 0.09, 0.22);
        break;
      case 'toggle':
        this.burst(now, 0.03, 420, 0.3);
        this.tone('sine', 190, 130, now, 0.06, 0.14);
        break;
      // Suena muchas veces seguidas al mover un mando: apenas un roce, grave.
      case 'adjust':
        if (now - this.adjusted < ADJUST_GAP) break;
        this.adjusted = now;
        this.tone('sine', 150, 120, now, 0.05, 0.05);
        break;
    }
  }

  /** Un golpe: `level`, de 0 a 1, ya tiene en cuenta la fuerza y la distancia. */
  impact(timbre: Timbre, level: number): void {
    const context = this.context;
    if (!context || context.state !== 'running' || level < 0.01) return;
    const now = context.currentTime;
    const out = this.machines;
    // Un poco distinto cada vez: dos golpes iguales suenan a máquina.
    const vary = 0.9 + Math.random() * 0.2;
    switch (timbre) {
      case 'metal':
        this.tone('sine', 1100 * vary, 1080 * vary, now, 0.5, level * 0.35, out);
        this.tone('sine', 3030 * vary, 3000 * vary, now, 0.22, level * 0.15, out);
        this.burst(now, 0.02, 4500, level * 0.5, out);
        break;
      case 'wood':
        this.burst(now, 0.06, 750 * vary, level * 0.9, out);
        this.tone('triangle', 230 * vary, 150, now, 0.08, level * 0.4, out);
        break;
      case 'plastic':
        this.burst(now, 0.04, 1800 * vary, level * 0.7, out);
        this.tone('square', 420 * vary, 300, now, 0.035, level * 0.12, out);
        break;
      case 'glass':
        this.tone('sine', 2700 * vary, 2650 * vary, now, 0.35, level * 0.25, out);
        this.tone('sine', 4100 * vary, 4000 * vary, now, 0.25, level * 0.15, out);
        this.burst(now, 0.015, 6500, level * 0.4, out);
        break;
      case 'soft':
        this.burst(now, 0.05, 320 * vary, level * 0.5, out);
        break;
      case 'hard':
        this.burst(now, 0.09, 260 * vary, level, out);
        this.tone('sine', 95 * vary, 50, now, 0.14, level * 0.6, out);
        break;
    }
  }

  /** Algo se rompe o se quema: un chasquido y un chisporroteo que se apaga. */
  breakage(): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    const now = context.currentTime;
    this.tone('square', 180, 60, now, 0.12, 0.35, this.machines);
    this.burst(now, 0.05, 1200, 0.8, this.machines);
    for (let i = 0; i < 9; i++) {
      const at = now + 0.04 + Math.random() * 0.45;
      this.burst(
        at,
        0.012,
        2500 + Math.random() * 3000,
        0.5 * (1 - (at - now) / 0.6),
        this.machines,
      );
    }
  }

  /** Un disparo: `grams` de pólvora, o 0 si lo empuja aire, y los m/s de la bala. */
  shot(grams: number, speed: number, place: Heard): void {
    const isFast = speed > 343;
    const key = `shot ${grams.toFixed(2)} ${isFast}`;
    const power = powerOf(grams);
    this.report(key, (rate) => gunshot(rate, grams, speed), power > 0 ? 0.4 + 0.6 * power : 0.16, {
      ...place,
      reach: 5 + 16 * power,
    });
  }

  /** Una explosión: `size`, de 0 a 1, lo grande que es. */
  explode(size: number, kind: BlastKind, place: Heard): void {
    const step = Math.round(Math.min(1, size) * 10) / 10;
    this.report(`${kind} ${step}`, (rate) => explosion(rate, step, kind), 0.6 + 0.4 * step, {
      ...place,
      reach: 8 + 24 * step,
    });
  }

  /** Una bala que da en algo: `level`, de 0 a 1. */
  strike(timbre: Timbre, level: number): void {
    this.impact(timbre, level);
    const context = this.context;
    if (!context || context.state !== 'running' || level < 0.01) return;
    const now = context.currentTime;
    this.burst(now, 0.018, timbre === 'soft' ? 700 : 3200, level * 0.9, this.machines);
    this.burst(now, 0.07, timbre === 'soft' ? 160 : 420, level * 1.1, this.machines);
  }

  /**
   * Hace sonar un estampido donde está: directo, y devuelto por la sala. Lejos llega más tarde, con
   * menos agudos y casi todo eco, y desde otra sala, apagado por las paredes.
   */
  private report(
    key: string,
    make: (rate: number) => Float32Array<ArrayBuffer>,
    loud: number,
    { away, space, isWalled, reach }: Heard & { readonly reach: number },
  ): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    const near = 1 / (1 + (away / reach) ** 2);
    if (near * loud < 0.004) return;
    let buffer = this.reports.get(key);
    if (!buffer) {
      const samples = make(context.sampleRate);
      buffer = context.createBuffer(1, samples.length, context.sampleRate);
      buffer.copyToChannel(samples, 0);
      // Con munición a medida podría haber miles.
      if (this.reports.size >= MOST_REPORTS) this.reports.delete(this.reports.keys().next().value!);
      this.reports.set(key, buffer);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    // Dos tiros seguidos no suenan calcados.
    source.playbackRate.value = 0.96 + Math.random() * 0.08;
    const air = context.createBiquadFilter();
    air.type = 'lowpass';
    air.Q.value = 0.3;
    air.frequency.value = isWalled ? 420 : Math.max(500, 19_000 / (1 + away / 30));
    const [direct, returned] = [context.createGain(), context.createGain()];
    const wall = isWalled ? 0.4 : 1;
    // Algo por encima del eco: de cerca manda el golpe.
    direct.gain.value = loud * near * wall * 1.35;
    returned.gain.value = loud * near ** 0.65 * wall * ROOMS[space].wet;
    source.connect(air);
    air.connect(direct).connect(this.blasts);
    air.connect(returned).connect(this.roomOf(space));
    source.start(context.currentTime + Math.min(away / 343, 4));
  }

  /** El eco de cada sala, que se calcula la primera vez que hace falta. */
  private roomOf(space: Space): ConvolverNode {
    const known = this.rooms.get(space);
    if (known) return known;
    const context = this.context!;
    const [left, right] = ([0, 1] as const).map((ear) => echoOf(context.sampleRate, space, ear));
    const echo = context.createBuffer(2, left!.length, context.sampleRate);
    echo.copyToChannel(left!, 0);
    echo.copyToChannel(right!, 1);
    const room = context.createConvolver();
    room.normalize = false;
    room.buffer = echo;
    room.connect(this.blasts);
    this.rooms.set(space, room);
    return room;
  }

  /** Un estampido sónico: dos golpes graves muy seguidos, el de la proa y el de la cola. */
  boom(level: number): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    for (const [wait, share] of [
      [0, 1],
      [0.13, 0.85],
    ] as const) {
      const at = context.currentTime + wait;
      const loud = level * share;
      // Un chasquido, y un golpe con cuerpo: solo con graves, en unos altavoces pequeños no se oye.
      this.burst(at, 0.06, 1500, loud * 1.8, this.machines);
      this.burst(at, 0.35, 420, loud * 3.5, this.machines);
      this.burst(at, 0.6, 150, loud * 4, this.machines);
      this.tone('sine', 120, 34, at, 0.5, loud * 1.6, this.machines);
    }
    // El eco que se aleja.
    this.burst(context.currentTime + 0.25, 1.8, 260, level * 1.6, this.machines);
  }

  /** Un globo que revienta. */
  pop(level: number): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    const now = context.currentTime;
    this.burst(now, 0.05, 1100, level * 2.2, this.machines);
    this.tone('triangle', 420, 90, now, 0.06, level * 0.7, this.machines);
  }

  /** Un vidrio que se hace trozos: el golpe y lo que cae después. */
  shatter(level: number): void {
    for (let i = 0; i < 3; i++) this.impact('glass', level);
    const context = this.context;
    if (!context || context.state !== 'running') return;
    for (let i = 0; i < 14; i++) {
      const at = context.currentTime + 0.05 + Math.random() * 0.7;
      const pitch = 2400 + Math.random() * 3600;
      this.tone('sine', pitch, pitch * 0.98, at, 0.12, level * 0.12, this.machines);
    }
  }

  /** Un chasquido de algo que arde. */
  crackle(level: number): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    const band = 700 + Math.random() * 2600;
    this.burst(context.currentTime, 0.02 + Math.random() * 0.03, band, level * 0.6, this.machines);
  }

  /** Clic de un contador Geiger: seco y corto. */
  click(level: number): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    this.burst(context.currentTime, 0.012, 1600, 0.3 * Math.min(1, level), this.machines);
  }

  private build(context: AudioContext): void {
    this.context = context;
    this.master = context.createGain();
    this.master.connect(context.destination);
    this.machines = context.createGain();
    this.machines.connect(this.master);
    this.interface = context.createGain();
    this.interface.connect(this.master);

    this.blasts = context.createDynamicsCompressor();
    this.blasts.threshold.value = -9;
    this.blasts.knee.value = 6;
    this.blasts.ratio.value = 12;
    this.blasts.attack.value = 0.001;
    this.blasts.release.value = 0.16;
    this.blasts.connect(this.machines);

    const samples = context.sampleRate;
    this.noise = context.createBuffer(1, samples, samples);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < samples; i++) data[i] = Math.random() * 2 - 1;

    // Motor eléctrico: una sierra grave y su octava, sin los agudos que cansan.
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = HUM_CUTOFF;
    const gain = context.createGain();
    gain.gain.value = 0;
    filter.connect(gain).connect(this.machines);
    const low = context.createOscillator();
    low.type = 'sawtooth';
    const high = context.createOscillator();
    high.type = 'square';
    const quiet = context.createGain();
    quiet.gain.value = 0.25;
    low.connect(filter);
    high.connect(quiet).connect(filter);
    low.start();
    high.start();
    this.hum = { low, high, gain };
    this.engine = this.buildEngine(context);
    this.weather = this.buildWeather(context);
    this.rocket = this.buildRoar(context, ROAR);
    const whine = context.createGain();
    whine.gain.value = 0;
    whine.connect(this.machines);
    const tones = [1, 1.51].map((ratio) => {
      const tone = context.createOscillator();
      tone.type = 'sine';
      tone.frequency.value = 300 * ratio;
      tone.connect(whine);
      tone.start();
      return tone;
    });
    this.whine = { gain: whine, tones };
    this.airstream = this.buildRoar(context, 400);
    this.timber = this.buildTimber(context);
    this.arc = this.buildArc(context);
    this.boil = {
      roll: this.buildRoar(context, 340).gain,
      simmer: this.buildRoar(context, 4200).gain,
    };
    this.setVolumes(this.volumes);
    // Los ecos, de uno en uno y antes de que hagan falta: calcularlos al disparar daría un tirón.
    (Object.keys(ROOMS) as Space[]).forEach((space, i) =>
      setTimeout(() => this.roomOf(space), 1500 + i * 700),
    );
  }

  /**
   * Motor de gasolina: a cada explosión, un golpe grave y una bocanada de ruido por el escape. Una
   * de cada dos es más fuerte, y eso le da el traqueteo.
   */
  private buildEngine(context: AudioContext): SoundEngine['engine'] {
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(this.machines);
    const muffler = context.createBiquadFilter();
    muffler.type = 'lowpass';
    muffler.frequency.value = MUFFLED;
    muffler.connect(gain);
    const puff = context.createGain();
    puff.gain.value = 0;
    const hiss = context.createBufferSource();
    hiss.buffer = this.noise;
    hiss.loop = true;
    hiss.connect(puff).connect(muffler);
    hiss.start();
    const beats = [1, 0.6].map((level) => {
      const beat = context.createOscillator();
      beat.type = 'sawtooth';
      beat.frequency.value = 12;
      const share = context.createGain();
      share.gain.value = level;
      beat.connect(share);
      share.connect(muffler);
      share.connect(puff.gain);
      beat.start();
      return beat;
    });
    return { beats, muffler, gain };
  }

  /** Madera que roza: tirones seguidos que hacen resonar la viga. */
  /** Un tren de estallidos muy cortos, sin los graves que una chispa no tiene. */
  private buildArc(context: AudioContext): SoundEngine['arc'] {
    const buzz = context.createOscillator();
    buzz.type = 'sawtooth';
    buzz.frequency.value = 100;
    const thin = context.createBiquadFilter();
    thin.type = 'highpass';
    thin.frequency.value = 350;
    const soft = context.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 5200;
    const gain = context.createGain();
    gain.gain.value = 0;
    buzz.connect(thin).connect(soft).connect(gain).connect(this.machines);
    buzz.start();
    return { buzz, gain };
  }

  private buildTimber(context: AudioContext): SoundEngine['timber'] {
    const slips = context.createOscillator();
    slips.type = 'sawtooth';
    slips.frequency.value = 20;
    const creak = context.createGain();
    creak.gain.value = 0;
    for (const [hertz, share] of [
      [240, 1],
      [610, 0.7],
      [1150, 0.3],
    ] as const) {
      const body = context.createBiquadFilter();
      body.type = 'bandpass';
      body.frequency.value = hertz;
      body.Q.value = 7;
      const part = context.createGain();
      part.gain.value = share * 4;
      slips.connect(body).connect(part).connect(creak);
    }
    creak.connect(this.machines);
    slips.start();
    const { gain: swish, filter: air } = this.buildRoar(context, 260);
    return { slips, creak, swish, air };
  }

  /** El mismo ruido, agudo para la lluvia y grave para el viento. */
  private buildWeather(context: AudioContext) {
    const hiss = context.createBufferSource();
    hiss.buffer = this.noise;
    hiss.loop = true;
    const channel = (type: BiquadFilterType, frequency: number) => {
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      const gain = context.createGain();
      gain.gain.value = 0;
      hiss.connect(filter).connect(gain).connect(this.machines);
      return { filter, gain };
    };
    const rain = channel('highpass', 1800);
    const wind = channel('lowpass', 300);
    hiss.start();
    return { rain: rain.gain, wind: wind.gain, gust: wind.filter };
  }

  /** Ruido seguido, por debajo de `cutoff` Hz. */
  private buildRoar(context: AudioContext, cutoff: number) {
    const roar = context.createBufferSource();
    roar.buffer = this.noise;
    roar.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = context.createGain();
    gain.gain.value = 0;
    roar.connect(filter).connect(gain).connect(this.machines);
    roar.start();
    return { gain, filter };
  }

  /** Un tono que va de `from` a `to` Hz y se apaga en `length` segundos. */
  private tone(
    type: OscillatorType,
    from: number,
    to: number,
    start: number,
    length: number,
    level: number,
    out: AudioNode | null = this.interface,
  ): void {
    const context = this.context!;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    oscillator.connect(gain).connect(out!);
    oscillator.start(start);
    oscillator.stop(start + length);
  }

  /** Un golpe de ruido filtrado alrededor de `band` Hz. */
  private burst(
    start: number,
    length: number,
    band: number,
    level: number,
    out: AudioNode | null = this.interface,
  ): void {
    const context = this.context!;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = band;
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    source.connect(filter).connect(gain).connect(out!);
    source.start(start, Math.random() * 0.5, length);
  }
}

export const sound = new SoundEngine();
