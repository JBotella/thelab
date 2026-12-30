import { describe, expect, it } from 'vitest';
import { COAT, DEFAULT_LOOK, lookOf, wear } from './appearance';

describe('aspecto', () => {
  it('sin nada guardado, el de entrada; lo que no existe se cambia por algo que sí', () => {
    expect(lookOf(undefined)).toEqual({
      ...DEFAULT_LOOK,
      pieces: { ...DEFAULT_LOOK.pieces },
    });
    const odd = lookOf({
      pieces: { head: 'toString', top: 'Capa', legs: 'Beach', feet: 'Casual2' },
      colors: { skin: 'rojo', hair: '#112233' },
    });
    expect(odd.pieces).toEqual({ head: 'Suit', top: COAT, legs: 'Beach', feet: 'Casual2' });
    expect(odd.colors).toEqual({ hair: '#112233' });
  });

  it('al cambiar de cuerpo sigue lo que los dos tienen', () => {
    const punk = lookOf({
      body: 'mujer',
      pieces: { head: 'Punk', top: COAT, legs: 'Farmer', feet: 'Casual2' },
    });
    expect(punk.pieces).toEqual({ head: 'Punk', top: COAT, legs: 'Casual', feet: 'Casual' });
  });

  it('otra prenda viene con su color, y otro peinado conserva el del pelo', () => {
    const painted = { ...DEFAULT_LOOK, colors: { top: '#111111', hair: '#222222' } };
    expect(wear(painted, 'top', 'Suit').colors).toEqual({ hair: '#222222' });
    expect(wear(painted, 'head', 'Punk').colors).toEqual(painted.colors);
  });
});
