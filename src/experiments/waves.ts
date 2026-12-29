import { quatFromEuler } from '@/core/math';
import type { Bench, Experiment } from './Bench';

const RIGHTWARD = quatFromEuler(0, Math.PI / 2, 0);

/** Un tubo con un altavoz delante de su boca, a la misma altura. */
export function tubeSet(b: Bench, pitch: number) {
  const tube = b.rest('wave.tube', [0.15, 0, 0], {
    name: 'Tubo',
    anchored: true,
    params: { length: 0.8, radius: 0.035 },
  });
  const speaker = b.rest(
    'wave.speaker',
    [-0.4, 0, 0],
    { name: 'Altavoz', anchored: true, params: { size: 0.16 } },
    RIGHTWARD,
  );
  b.control(speaker, pitch);
  return { tube, speaker };
}

export const vibratingString = (b: Bench) =>
  b.rest('wave.string', [0, 0, 0], {
    name: 'Cuerda',
    anchored: true,
    params: { length: 1.2, tension: 10, density: 5 },
  });

const fork = (b: Bench, x: number, pitch: number, name: string) =>
  b.rest('wave.fork', [x, 0, 0], { name, anchored: true, params: { pitch } });
const microphone = (b: Bench, x: number, z = 0) =>
  b.rest('wave.microphone', [x, 0, z], { name: 'Micrófono', anchored: true });

export const waves: readonly Experiment[] = [
  {
    id: 'simpatia',
    name: 'Suena solo',
    note: 'Golpea con E el diapasón de la izquierda: el del centro, que es igual, se pone a sonar. El otro no.',
    build: (b) => {
      fork(b, -0.4, 440, 'Diapasón A');
      fork(b, -0.1, 440, 'Diapasón igual');
      fork(b, 0.2, 466, 'Diapasón distinto');
      microphone(b, 0.65);
    },
  },
  {
    id: 'batidos',
    name: 'Batidos',
    note: 'Golpea los dos seguidos: 440 y 443 Hz juntos suben y bajan tres veces por segundo.',
    build: (b) => {
      fork(b, -0.3, 440, 'Diapasón de 440');
      fork(b, 0, 443, 'Diapasón de 443');
      microphone(b, 0.45);
    },
  },
  {
    id: 'cuerda',
    name: 'Cuerda vibrante',
    note: 'Sube la frecuencia con la rueda y busca las que hacen vientres: 18,5 Hz, 37, 56…',
    build: (b) => {
      b.control(vibratingString(b), 37.5);
    },
  },
  {
    id: 'tubo',
    name: 'Tubo que resuena',
    note: 'Suena un la. Mueve el émbolo con la rueda y busca los largos en los que suena más.',
    build: (b) => {
      tubeSet(b, 440);
    },
  },
  {
    id: 'silencio',
    name: 'Dos que se anulan',
    note: 'Los dos altavoces dan lo mismo. El micrófono está donde se anulan: calla uno y verás que marca más.',
    build: (b) => {
      for (const [x, name] of [
        [-0.6, 'izquierdo'],
        [0.6, 'derecho'],
      ] as const) {
        const speaker = b.rest('wave.speaker', [x, 0, -0.1], {
          name: `Altavoz ${name}`,
          anchored: true,
        });
        b.control(speaker, 600);
      }
      microphone(b, 0.155, 0.2);
    },
  },
  {
    id: 'cubeta',
    name: 'Cubeta de ondas',
    note: 'A la izquierda, dos fuentes; a la derecha, dos rendijas. Cambia la frecuencia con la rueda.',
    build: (b) => {
      for (const [x, scene, name] of [
        [-0.45, 1, 'Dos fuentes'],
        [0.45, 4, 'Dos rendijas'],
      ] as const) {
        b.rest('wave.tank', [x, 0, 0], { name, anchored: true, params: { scene } });
      }
    },
  },
  {
    id: 'doppler',
    name: 'Altavoz que gira',
    note: 'Ya está en marcha: el tono sube cuando se acerca y baja cuando se aleja. Es el efecto Doppler.',
    build: (b) => {
      const motor = b.rest('motor.electric', [-0.25, 0, 0], {
        name: 'Motor',
        anchored: true,
        params: { speed: 180 },
      });
      const arm = b.mount('primitive.box', motor, {
        name: 'Brazo',
        materialId: 'aluminium',
        params: { width: 0.9, height: 0.02, depth: 0.06 },
      });
      const [x, y, z] = arm.transform.position;
      for (const [side, name] of [
        [-1, 'Altavoz'],
        [1, 'Contrapeso'],
      ] as const) {
        const speaker = b.hang('wave.speaker', [x + side * 0.38, y + 0.061, z], {
          name,
          params: { size: 0.1 },
        });
        b.link('weld', speaker, arm);
        if (side < 0) b.control(speaker, 500);
      }
      b.run(motor);
      microphone(b, 0.75);
    },
  },
];
