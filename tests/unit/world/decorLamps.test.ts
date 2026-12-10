import { MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { DecorView } from '../../../src/world/DecorView';

const item = (kind: 'lamppost' | 'roundTree', x: number) => ({
  kind,
  x,
  y: 1,
  z: 2,
  rotation: 0,
  scale: 1,
  tint: 0,
});

describe('Lampadaires du décor : où poser les halos de nuit', () => {
  it('liste les ampoules (coordonnées de rendu) et signale chaque changement', () => {
    const origin = new FloatingOrigin();
    const view = new DecorView(new MeshStandardMaterial(), origin);
    const v0 = view.lampVersion;
    view.addBatch('a', [item('lamppost', 10), item('roundTree', 20)]);
    expect(view.lampVersion).toBeGreaterThan(v0);
    const out: number[] = [];
    view.lampPositions(out);
    expect(out).toEqual([10, 1 + 3.5, 2]);
    const v1 = view.lampVersion;
    view.addBatch('b', [item('roundTree', 30)]);
    expect(view.lampVersion).toBe(v1);
    view.removeBatch('a');
    view.lampPositions(out);
    expect(out).toEqual([]);
    view.dispose();
  });
});
