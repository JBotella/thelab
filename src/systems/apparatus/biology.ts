import { EYEPIECE, OBJECTIVES, SPECIES } from '@/entities/biology/data';
import { doublings, grow, multiply, photosynthesis, type Growth } from '@/systems/biology/growth';
import { clock, paceOf, shownPace } from './chemistry';
import { Apparatus, type ApparatusReading, type ModelOf, type Surroundings } from './types';

/** µm de lado a lado que se ven con un aumento. */
const fieldAt = (objective: number) => 18_000 / objective;

/** Microscopio: enseña la preparación en su pantalla. */
export class Microscope extends Apparatus<ModelOf<'microscope'>> {
  private index = 0;
  /** s */
  time = 0;

  step(dt: number, world: Surroundings): void {
    this.time += dt;
    this.index = Math.round(world.controlOf(this.entity));
  }

  /** µm que se ven de lado a lado. */
  get field(): number {
    return fieldAt(OBJECTIVES[this.index] ?? OBJECTIVES[0]);
  }

  get reading(): ApparatusReading {
    const power = (OBJECTIVES[this.index] ?? OBJECTIVES[0]) * EYEPIECE;
    return {
      quantities: [
        { key: 'power', label: 'Aumentos', value: power, unit: '×', digits: 4 },
        { key: 'field', label: 'Se ven de lado a lado', value: this.field, unit: 'µm', digits: 4 },
      ],
    };
  }
}

/** Bacterias que caben en una placa, y con las que empieza. */
const MOST = 2e9;
const SOWN = 100;

/** Placa de cultivo en una estufa a la temperatura que se elija. */
export class Dish extends Apparatus<ModelOf<'dish'>> {
  count = SOWN;
  private elapsed = 0;
  private pace = 1;
  private curve: (readonly [number, number])[] = [];

  step(dt: number, world: Surroundings): void {
    if (!world.isActive(this.entity.id)) return;
    this.pace = paceOf(world, this);
    const time = dt * this.pace;
    this.elapsed += time;
    this.count = multiply(this.count, MOST, doublings(this.model.celsius), time);
    const last = this.curve.at(-1)?.[0] ?? -1;
    const hours = this.elapsed / 3600;
    // Se dibuja en potencias de diez: así una duplicación constante es una recta.
    if (hours - last > 0.15)
      this.curve = [...this.curve.slice(-200), [hours, Math.log10(this.count)]];
  }

  get reading(): ApparatusReading {
    const { count, elapsed, curve } = this;
    const rate = doublings(this.model.celsius);
    return {
      quantities: [
        { key: 'count', label: 'Bacterias', value: count, unit: '', digits: 3 },
        { key: 'hours', label: 'Han pasado', value: elapsed / 3600, unit: 'h' },
        {
          key: 'double',
          label: 'Se duplican cada',
          value: rate > 0 ? 1 / rate / 60 : null,
          unit: 'min',
        },
      ],
      status:
        rate === 0
          ? this.model.celsius < 20
            ? 'Con este frío no crecen'
            : 'Con este calor mueren'
          : count > MOST * 0.98
            ? 'No queda comida'
            : `${clock(elapsed)}. ${shownPace(this.pace)}`,
      ...(curve.length > 1 ? { curve: { x: 'h', y: 'ceros', points: curve } } : {}),
    };
  }
}

/** Maceta con una semilla. */
export class Plant extends Apparatus<ModelOf<'plant'>> {
  private days = 0;
  private pace = 1;

  step(dt: number, world: Surroundings): void {
    if (!world.isActive(this.entity.id)) return;
    this.pace = paceOf(world, this);
    // Cuando ya ha crecido del todo, se queda así.
    this.days = Math.min(this.days + (dt * this.pace) / 86_400, 200);
  }

  get growth(): Growth {
    const { species, light, water } = this.model;
    return grow(SPECIES[species]!, this.days, light, water);
  }

  get reading(): ApparatusReading {
    const { height, green, alive, days } = this.growth;
    const status = !alive
      ? 'Ha muerto'
      : height === 0
        ? 'Aún no ha brotado'
        : green < 0.3
          ? 'Pálida: busca la luz'
          : 'Creciendo';
    return {
      quantities: [
        { key: 'height', label: 'Mide', value: height * 100, unit: 'cm' },
        { key: 'days', label: 'Días', value: days, unit: '' },
      ],
      status: `${status}. ${shownPace(this.pace)}`,
    };
  }
}

/** Ramita de elodea en agua, con una lámpara: suelta oxígeno al hacer la fotosíntesis. */
export class Waterweed extends Apparatus<ModelOf<'waterweed'>> {
  /** Burbujas por minuto. */
  rate = 0;
  light = 0;
  private made = 0;

  step(dt: number, world: Surroundings): void {
    this.light = world.controlOf(this.entity) / 100;
    const wanted = photosynthesis(this.light, world.rules.temperature, this.model.carbon);
    // La planta tarda unos segundos en ponerse al día.
    this.rate += (wanted - this.rate) * Math.min(1, dt / 2);
    this.made += (this.rate / 60) * dt;
  }

  get reading(): ApparatusReading {
    return {
      quantities: [
        { key: 'rate', label: 'Oxígeno', value: this.rate, unit: 'burbujas/min' },
        { key: 'light', label: 'Luz', value: this.light * 100, unit: '%' },
        { key: 'made', label: 'Burbujas en total', value: Math.floor(this.made), unit: '' },
      ],
      ...(this.light > 0 ? {} : { status: 'A oscuras: respira, como tú' }),
    };
  }
}
