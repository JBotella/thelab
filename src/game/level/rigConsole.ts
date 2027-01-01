import type { Vec3 } from '@/core/math';
import { buildConsole } from './console';
import type { LevelBuilder } from './LevelBuilder';
import type { RigId } from './types';

/** El pupitre de una máquina: cada botón, su texto, su orden y lo que dice al mirarlo. El primero, rojo; el último, los ajustes. */
export const rigConsole = (
  b: LevelBuilder,
  rig: RigId,
  at: Vec3,
  faces: Parameters<typeof buildConsole>[2],
  buttons: readonly (readonly [text: string, command: string, action: string])[],
  /** m desde los que se llega a los botones, si son más que de costumbre. */
  reach?: number,
): void =>
  buildConsole(
    b,
    at,
    faces,
    [...buttons, ['AJUSTES', 'settings', 'Ajustarla a tu gusto'] as const].map(
      ([text, command, action], i) => ({
        text,
        ...(i === 0 && { material: 'lab-red' as const }),
        station: (bounds) => ({
          kind: 'rig',
          rig,
          command,
          action,
          bounds,
          ...(reach !== undefined && { reach }),
        }),
      }),
    ),
  );
