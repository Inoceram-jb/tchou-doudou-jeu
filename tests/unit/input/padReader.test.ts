import { describe, expect, it } from 'vitest';
import { PadReader, type RawPad } from '../../../src/input/PadReader';

function raw(pressedIndices: number[], axisX = 0): RawPad {
  return {
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressedIndices.includes(i) })),
    axes: [axisX, 0, 0, 0],
  };
}

describe('PadReader (mapping standard Xbox)', () => {
  it.each([
    [0, 'A'],
    [1, 'B'],
    [2, 'X'],
    [3, 'Y'],
    [4, 'LB'],
    [5, 'RB'],
    [6, 'LT'],
    [7, 'RT'],
    [8, 'VIEW'],
    [9, 'MENU'],
    [12, 'DPAD_UP'],
    [13, 'DPAD_DOWN'],
    [14, 'DPAD_LEFT'],
    [15, 'DPAD_RIGHT'],
  ])('le bouton %i se lit %s', (index, control) => {
    const reader = new PadReader();
    expect([...reader.read(raw([index]))]).toEqual([control]);
  });

  it('un bouton qu’aucune position ne nomme se lit BTN<indice> (réglable au menu parent)', () => {
    const reader = new PadReader();
    const buttons = Array.from({ length: 40 }, (_, i) => ({ pressed: i === 17 || i === 33 }));
    expect([...reader.read({ buttons, axes: [] })]).toEqual(['BTN17']);
  });

  it('supporte une manette qui expose moins de boutons', () => {
    const reader = new PadReader();
    const down = reader.read({ buttons: [{ pressed: true }], axes: [] });
    expect([...down]).toEqual(['A']);
  });

  describe('stick gauche horizontal : lecture digitale, seuil 0,6 et hystérésis', () => {
    it('ne déclenche rien sous le seuil', () => {
      const reader = new PadReader();
      expect(reader.read(raw([], -0.59)).has('STICK_LEFT')).toBe(false);
      expect(reader.read(raw([], 0.59)).has('STICK_RIGHT')).toBe(false);
    });

    it('déclenche à 0,6', () => {
      const reader = new PadReader();
      expect(reader.read(raw([], -0.6)).has('STICK_LEFT')).toBe(true);
      const other = new PadReader();
      expect(other.read(raw([], 0.6)).has('STICK_RIGHT')).toBe(true);
    });

    it('reste enfoncé tant que le stick ne repasse pas sous 0,4 (pas de rebond)', () => {
      const reader = new PadReader();
      reader.read(raw([], 0.7));
      expect(reader.read(raw([], 0.45)).has('STICK_RIGHT')).toBe(true);
      expect(reader.read(raw([], 0.39)).has('STICK_RIGHT')).toBe(false);
      expect(reader.read(raw([], 0.55)).has('STICK_RIGHT')).toBe(false);
    });
  });
});
