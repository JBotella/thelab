import { useEffect } from 'react';
import { sound } from '@/engine/audio/SoundEngine';
import { getPart } from '@/entities/registry';
import { isSwitch } from '@/state/editorActions';
import { useSettingsStore } from '@/state/settingsStore';
import { useWorldStore } from '@/state/worldStore';

const count = (record: object) => Object.keys(record).length;

/** Suena al cambiar el laboratorio: colocar, quitar, unir y accionar. Elegir algo no suena. */
export function SoundEffects() {
  useEffect(() => {
    // El navegador solo deja sonar algo después de un gesto del jugador.
    const wake = () => sound.wake();
    window.addEventListener('pointerdown', wake, true);
    window.addEventListener('keydown', wake, true);

    const applyVolumes = () => sound.setVolumes(useSettingsStore.getState());
    applyVolumes();
    const unsubscribeSettings = useSettingsStore.subscribe(applyVolumes);

    const unsubscribeWorld = useWorldStore.subscribe(({ world }, { world: before }) => {
      // Abrir otro laboratorio no es colocar todas sus piezas.
      if (world === before || world.id !== before.id) return;
      const added = count(world.entities) - count(before.entities);
      if (added > 0) sound.play('place');
      else if (added < 0) sound.play('remove');
      else if (count(world.connections) > count(before.connections)) sound.play('link');
      else if (world.controls !== before.controls) {
        const moved = Object.keys(world.controls).find(
          (id) => world.controls[id] !== before.controls[id],
        );
        const entity = moved === undefined ? undefined : world.entities[moved];
        const control = entity && getPart(entity.type).control;
        sound.play(control && !isSwitch(control) ? 'adjust' : 'toggle');
      }
    });

    return () => {
      window.removeEventListener('pointerdown', wake, true);
      window.removeEventListener('keydown', wake, true);
      unsubscribeSettings();
      unsubscribeWorld();
    };
  }, []);

  return null;
}
