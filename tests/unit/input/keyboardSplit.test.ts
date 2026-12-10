import { describe, expect, it } from 'vitest';
import { isNumpadControl, splitNumpad } from '../../../src/input/bindings';

/**
 * Un clavier, deux joueurs (recette M6) : l'enfant garde les flèches et la gauche du
 * clavier, le parent copilote avec le pavé numérique (et la souris).
 */
describe('isNumpadControl', () => {
  it('les touches du pavé, chiffres, point et Entrée compris', () => {
    for (const c of ['Numpad0', 'Numpad5', 'NumpadDecimal', 'NumpadEnter', 'NumpadAdd']) {
      expect(isNumpadControl(c), c).toBe(true);
    }
  });

  it('avec Ctrl aussi ; pas les chiffres du haut ni les flèches', () => {
    expect(isNumpadControl('Ctrl+Numpad1')).toBe(true);
    for (const c of ['Digit1', 'ArrowUp', 'Space', 'Enter', 'Ctrl+KeyP']) {
      expect(isNumpadControl(c), c).toBe(false);
    }
  });
});

describe('splitNumpad', () => {
  it('répartit les touches enfoncées entre le clavier de J1 et le pavé du copilote', () => {
    const main = new Set(['ancienne']);
    const numpad = new Set(['ancienne']);
    splitNumpad(new Set(['ArrowUp', 'Numpad3', 'Space', 'NumpadEnter']), main, numpad);
    expect([...main]).toEqual(['ArrowUp', 'Space']);
    expect([...numpad]).toEqual(['Numpad3', 'NumpadEnter']);
  });
});
