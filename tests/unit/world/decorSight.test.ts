import { MeshStandardMaterial } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import type { DecorKind } from '../../../src/models/decor';
import type { DecorItem } from '../../../src/world/chunkDecor';
import { DecorView } from '../../../src/world/DecorView';

const item = (kind: DecorKind, x: number, z: number): DecorItem => ({
  kind,
  x,
  y: 0,
  z,
  rotation: 0,
  scale: 1,
  tint: 0,
});

/** Caméra en (0, 0), loco en (20, 0) : vue de dessus. */
const EYE = { x: 0, z: 0 };
const LOCO = { x: 20, z: 0 };
let view: DecorView;

beforeEach(() => {
  view = new DecorView(new MeshStandardMaterial(), new FloatingOrigin());
});

describe('DecorView.blocksSight : le décor qui masque la loco (cinématique, CAM3)', () => {
  it('un arbre entre la caméra et la loco masque la vue ; un arbre à côté, non', () => {
    view.addBatch('a', [item('roundTree', 10, 4)]);
    expect(view.blocksSight(EYE, LOCO)).toBe(false);
    view.addBatch('b', [item('roundTree', 10, 1)]);
    expect(view.blocksSight(EYE, LOCO)).toBe(true);
  });

  it('une maison derrière la loco ou derrière la caméra ne masque rien', () => {
    view.addBatch('a', [item('farmhouse', 26, 0), item('barn', -6, 0)]);
    expect(view.blocksSight(EYE, LOCO)).toBe(false);
  });

  it('la caméra dans un arbre : vue masquée', () => {
    view.addBatch('a', [item('pineTree', 0.5, 0.5)]);
    expect(view.blocksSight(EYE, LOCO)).toBe(true);
  });

  it('fleurs, clôtures, lampadaires et épouvantails ne masquent pas la loco', () => {
    const kinds: DecorKind[] = ['flowers', 'fence', 'lamppost', 'scarecrow'];
    view.addBatch(
      'a',
      kinds.map((k, i) => item(k, 4 + 3 * i, 0)),
    );
    expect(view.blocksSight(EYE, LOCO)).toBe(false);
  });

  it('un objet effacé (clairière de la maison du défi) ou retiré ne masque plus rien', () => {
    view.addBatch('arbre', [item('roundTree', 10, 0)]);
    expect(view.blocksSight(EYE, LOCO)).toBe(true);
    view.addBatch('défi', [item('building', 10, 9)], 4);
    expect(view.blocksSight(EYE, LOCO)).toBe(false);
    view.removeBatch('défi');
    view.removeBatch('arbre');
    expect(view.blocksSight(EYE, LOCO)).toBe(false);
  });
});
