import { useEffect, useMemo, useState } from 'react';
import { lookOf } from '@/entities/appearance';
import { useSettingsStore } from '@/state/settingsStore';
import { Figure } from './Figure';
import { loadWardrobe, type Wardrobe } from './wardrobe';

/** Quien juega, con el aspecto elegido; hasta que se descarga, nada. */
export function useFigure(): Figure | null {
  const saved = useSettingsStore((state) => state.look);
  const look = useMemo(() => lookOf(saved), [saved]);
  const { body } = look;
  const [wardrobe, setWardrobe] = useState<Wardrobe | null>(null);
  useEffect(() => {
    let isCurrent = true;
    loadWardrobe(body).then(
      (loaded) => isCurrent && setWardrobe(loaded),
      (error: unknown) => console.error('No se ha podido cargar el personaje.', error),
    );
    return () => {
      isCurrent = false;
    };
  }, [body]);
  const figure = useMemo(() => wardrobe && new Figure(wardrobe), [wardrobe]);
  useEffect(() => {
    // Al cambiar de cuerpo, el de antes sigue con lo suyo hasta que llega el nuevo.
    if (figure?.body === look.body) figure.dress(look);
  }, [figure, look]);
  useEffect(() => () => figure?.dispose(), [figure]);
  return figure;
}
