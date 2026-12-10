import { MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import type { DecorKind } from '../../../src/models/decor';
import { DecorView } from '../../../src/world/DecorView';

const item = (kind: DecorKind, x: number, z = 0) => ({
  kind,
  x,
  y: 0,
  z,
  rotation: 0,
  scale: 1,
  tint: 0,
});

const kinds = (view: DecorView): string[] => [...view.instances()].map((d) => d.kind).sort();

/**
 * Maison du défi « Où est… ? » (retour de test sur B1) : posée avec une clairière, elle efface le
 * décor qui la touche ou la serre de trop près, et le rend quand elle s'en va.
 */
describe('Décor : une maison posée avec sa clairière', () => {
  it('efface ce qui la touche ou la serre de moins de 2,5 m, et le rend après', () => {
    const view = new DecorView(new MeshStandardMaterial(), new FloatingOrigin());
    // Maison (rayon 3,6) en 0 ; buisson (rayon 1,3) : effacé à 7,3 m, gardé à 7,5 m.
    view.addBatch('c:0,0', [
      item('roundTree', 4),
      item('bush', 7.3),
      item('bush', 0, 7.5),
      item('lamppost', -5),
    ]);
    const lamps: number[] = [];
    view.lampPositions(lamps);
    expect(lamps).toHaveLength(3);
    const version = view.lampVersion;
    const ids = view.addBatch('edu:house', [item('farmhouse', 0)], 2.5);
    expect(ids).toHaveLength(1);
    expect(kinds(view)).toEqual(['bush', 'farmhouse']);
    expect(view.mesh.getVisibleAt(ids[0]!)).toBe(true);
    // Le lampadaire effacé n'allume plus de halo la nuit.
    expect(view.lampVersion).not.toBe(version);
    view.lampPositions(lamps);
    expect(lamps).toEqual([]);
    // Un chunk construit ensuite ne pousse rien dans la clairière.
    view.addBatch('c:0,1', [item('pineTree', 2, 2), item('pineTree', 30)]);
    expect(kinds(view)).toEqual(['bush', 'farmhouse', 'pineTree']);
    // La qualité adaptative ne fait pas revenir le décor de remplissage effacé.
    view.setDensity(0.5);
    view.setDensity(1);
    expect(kinds(view)).toEqual(['bush', 'farmhouse', 'pineTree']);
    // La maison s'en va : tout revient.
    view.removeBatch('edu:house');
    expect(kinds(view)).toEqual(['bush', 'bush', 'lamppost', 'pineTree', 'pineTree', 'roundTree']);
    view.lampPositions(lamps);
    expect(lamps).toHaveLength(3);
    view.dispose();
  });
});
