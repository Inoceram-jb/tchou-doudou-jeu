import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { FEATURE_LENGTH } from '../../../src/track/PieceCatalog';
import type { BiomeId } from '../../../src/world/biomeIds';
import { BIOME_DEFS } from '../../../src/world/biomes';
import { lineSegment } from '../../../src/track/segments';
import { createRibbonGeometry, fillRibbon, ROAD_LIFT } from '../../../src/world/courseRibbon';
import { coursesFor } from '../../../src/world/featureCourses';
import { TrackIndex } from '../../../src/world/TrackIndex';

describe('Ruban de route ou de rivière le long d’un tracé', () => {
  const index = new TrackIndex();
  const seg = lineSegment({ x: 0, z: 0, heading: 0 }, FEATURE_LENGTH.crossing, {
    piece: 'CROSSING',
    index: 1,
    feature: 'crossing',
  });
  index.add(seg);
  const [road] = coursesFor(seg, index);

  it('posé sur le relief, faces vers le haut, sur toute la longueur du tracé', () => {
    const g = createRibbonGeometry();
    const ground = (x: number, z: number) => 0.05 * z + 0.01 * x;
    fillRibbon(g, road!, 0, 0, ground);
    const pos = g.getAttribute('position');
    const count = g.drawRange.count;
    expect(count).toBe((road!.xs.length - 1) * 3 * 6);
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < count; i++) {
      expect(pos.getY(i)).toBeCloseTo(ground(pos.getX(i), pos.getZ(i)) + ROAD_LIFT, 5);
      minZ = Math.min(minZ, pos.getZ(i));
      maxZ = Math.max(maxZ, pos.getZ(i));
    }
    expect(maxZ - minZ).toBeGreaterThan(120);
    // Chaque triangle regarde vers le ciel.
    for (let t = 0; t < count; t += 3) {
      const ax = pos.getX(t),
        az = pos.getZ(t);
      const bx = pos.getX(t + 1) - ax,
        bz = pos.getZ(t + 1) - az;
      const cx = pos.getX(t + 2) - ax,
        cz = pos.getZ(t + 2) - az;
      // Composante y du produit vectoriel (b × c).
      expect(bz * cx - bx * cz).toBeGreaterThan(0);
    }
  });
});

describe('La rivière sous le pont, selon le biome', () => {
  /** Couleurs du bord (presque toute sa largeur) et du fil du milieu de la rivière (sRGB). */
  const river = (biome: BiomeId): { edge: string; middle: string } => {
    const index = new TrackIndex();
    const seg = lineSegment({ x: 0, z: 0, heading: 0 }, FEATURE_LENGTH.bridge, {
      piece: 'BRIDGE',
      index: 1,
      feature: 'bridge',
      biome,
    });
    index.add(seg);
    const course = coursesFor(seg, index).find((c) => c.kind === 'river');
    const g = createRibbonGeometry();
    fillRibbon(g, course!, 0, 0, () => 0);
    const col = g.getAttribute('color');
    // Le bord gauche (lane 0), puis le 1er triangle du fil du milieu (lane 1).
    const hex = (v: number) => new Color(col.getX(v), col.getY(v), col.getZ(v)).getHexString();
    return { edge: hex(0), middle: hex(6) };
  };

  it('bleue partout, comme avant ; en chocolat dans le pays des Bonbons (addendum 0.4)', () => {
    expect(river('countryside')).toEqual({ edge: '8fd3f7', middle: '5db8f0' });
    expect(river('forest')).toEqual(river('countryside'));
    const chocolate = river('candy');
    expect(chocolate.edge).toBe(BIOME_DEFS.candy.waterColor?.slice(1).toLowerCase());
    // Le fil du milieu, un peu plus sombre (comme l'eau bleue).
    expect(parseInt(chocolate.middle, 16)).toBeLessThan(parseInt(chocolate.edge, 16));
  });
});
