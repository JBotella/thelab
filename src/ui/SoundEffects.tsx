import { useEffect } from 'react';
import { sound } from '@/engine/audio/SoundEngine';
import { useSettingsStore } from '@/state/settingsStore';
import { useWorldStore } from '@/state/worldStore';

const count = (record: object) => Object.keys(record).length;

/** Suena al pulsar botones y al cambiar el laboratorio: colocar, quitar, unir y accionar. */
export function SoundEffects() {
  useEffect(() => {
    // El navegador solo deja sonar algo después de un gesto del jugador.
    const wake = () => sound.wake();
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest('button')) sound.play('click');
    };
    window.addEventListener('pointerdown', wake, true);
    window.addEventListener('keydown', wake, true);
    window.addEventListener('click', onClick, true);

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
      else if (world.controls !== before.controls) sound.play('toggle');
    });

    return () => {
      window.removeEventListener('pointerdown', wake, true);
      window.removeEventListener('keydown', wake, true);
      window.removeEventListener('click', onClick, true);
      unsubscribeSettings();
      unsubscribeWorld();
    };
  }, []);

  return null;
}
