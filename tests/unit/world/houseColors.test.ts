import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import { DECOR_KINDS, wallColor } from '../../../src/models/decor';
import { BASE_COLORS, PALETTE } from '../../../src/models/palette';
import {
  houseColor,
  isHouse,
  PASTELS,
  pastelIndex,
  repaintTint,
  vocalName,
} from '../../../src/world/houseColors';

/** Copilote, « toucher le monde » (GDD §11) : la maison clignote et la voix dit sa couleur. */
describe('houseColors', () => {
  it('les maisons du décor clignotent ; les arbres, non', () => {
    for (const kind of [
      'farmhouse',
      'barn',
      'cabin',
      'chalet',
      'building',
      'tallBuilding',
    ] as const)
      expect(isHouse(kind), kind).toBe(true);
    for (const kind of ['roundTree', 'fence', 'lamppost', 'windmill'] as const)
      expect(isHouse(kind), kind).toBe(false);
  });

  it('chaque bâtiment porte son nom vocal : un immeuble n’est pas une maison (V1)', () => {
    expect(vocalName('farmhouse')).toBe('house');
    expect(vocalName('building')).toBe('building');
    expect(vocalName('tallBuilding')).toBe('building');
    expect(vocalName('barn')).toBe('farm');
    expect(vocalName('chalet')).toBe('chalet');
    expect(vocalName('cabin')).toBe('cabin');
    expect(vocalName('windmill')).toBeNull();
    // Tout ce qui clignote a un nom, et rien d'autre.
    for (const kind of DECOR_KINDS) expect(vocalName(kind) !== null, kind).toBe(isHouse(kind));
  });

  it('repeint, un bâtiment a des murs de la couleur demandée, quelle que soit sa couleur d’origine', () => {
    for (const kind of DECOR_KINDS.filter(isHouse)) {
      for (const color of BASE_COLORS) {
        const tint = repaintTint(kind, color, new Color());
        const walls = new Color(wallColor(kind)).multiply(tint);
        const wanted = new Color(PALETTE[color]);
        expect(walls.r, `${kind} ${color}`).toBeCloseTo(wanted.r, 5);
        expect(walls.g, `${kind} ${color}`).toBeCloseTo(wanted.g, 5);
        expect(walls.b, `${kind} ${color}`).toBeCloseTo(wanted.b, 5);
      }
    }
  });

  it('immeubles : la couleur de leur façade pastel', () => {
    const tintOf = (i: number) => (i + 0.5) / PASTELS.length;
    expect(pastelIndex(tintOf(1))).toBe(1);
    expect(houseColor('building', tintOf(1))).toBe('sky');
    expect(houseColor('tallBuilding', tintOf(2))).toBe('sun');
    expect(houseColor('building', tintOf(3))).toBe('apple');
    expect(houseColor('building', tintOf(4))).toBe('violet');
    expect(houseColor('building', tintOf(5))).toBe('orange');
  });

  it('une façade rose n’est pas « rouge » : la voix ne dit rien plutôt qu’une fausse couleur', () => {
    expect(houseColor('building', 0.01)).toBeNull();
  });

  it('seule la couleur des murs se dit : grange rouge ; ferme blanche au toit rouge, rien', () => {
    expect(houseColor('barn', 0)).toBe('tomato');
    expect(houseColor('farmhouse', 0.7)).toBeNull();
    expect(houseColor('cabin', 0.3)).toBeNull();
    expect(houseColor('chalet', 0.3)).toBeNull();
    expect(houseColor('roundTree', 0.3)).toBeNull();
  });
});
