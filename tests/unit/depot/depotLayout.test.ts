import { describe, expect, it } from 'vitest';
import {
  DEPOT,
  depotCamera,
  shelfSlotX,
  spokePose,
  tableAngleFor,
} from '../../../src/depot/depotLayout';
import { LOCO_IDS, WAGON_KINDS } from '../../../src/train/catalog';

const deg = (r: number) => (r * 180) / Math.PI;

describe('Dépôt — plaque tournante en étoile (GDD §8.3)', () => {
  it('la loco choisie a son spoke tourné vers la caméra, nez vers elle', () => {
    for (let i = 0; i < LOCO_IDS.length; i++) {
      const pose = spokePose(i, tableAngleFor(i));
      // Devant la plaque (côté caméra, +z), au milieu (x ≈ centre).
      expect(pose.z).toBeGreaterThan(DEPOT.table.z + 1);
      expect(pose.x).toBeCloseTo(DEPOT.table.x, 6);
      // Cap θ = −90° ⇒ le modèle (face +X) regarde vers +z, la caméra.
      expect(deg(pose.heading) % 360).toBeCloseTo(-90, 6);
    }
  });

  it('les 5 locos sont réparties tous les 72°, sans se chevaucher', () => {
    const poses = LOCO_IDS.map((_, i) => spokePose(i, 0));
    for (let i = 0; i < poses.length; i++) {
      const a = poses[i]!;
      const b = poses[(i + 1) % poses.length]!;
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2.5);
    }
  });

  it('tourner d’un cran = une part de tour par loco (Étoile comprise), dans le bon sens', () => {
    expect(LOCO_IDS).toHaveLength(6);
    expect(tableAngleFor(1) - tableAngleFor(0)).toBeCloseTo(-(2 * Math.PI) / 6, 6);
  });
});

describe('Dépôt — étagère et cadrage', () => {
  it.each([8, WAGON_KINDS.length])(
    'les %i wagons de l’étagère sont alignés, centrés, sans se toucher',
    (count) => {
      const xs = Array.from({ length: count }, (_, i) => shelfSlotX(i, count));
      expect(xs[0]! + xs.at(-1)!).toBeCloseTo(0, 6);
      for (let i = 1; i < xs.length; i++) {
        expect(xs[i]! - xs[i - 1]!).toBeGreaterThan(DEPOT.shelf.wagonLength + 0.2);
      }
    },
  );

  it('étape loco : la caméra regarde la plaque ; étape wagons : tout le train tient dans le champ', () => {
    const loco = depotCamera('loco', 0);
    // Regard sur la plaque, un peu en avant : la loco choisie est au centre de l’image.
    expect(loco.target.z).toBeGreaterThan(DEPOT.table.z);
    expect(loco.target.z).toBeLessThan(DEPOT.table.z + DEPOT.table.spoke);
    let previous = 0;
    for (const length of [5, 20, 45]) {
      const cam = depotCamera('wagons', length);
      const distance = Math.hypot(cam.position.z - cam.target.z, cam.position.y - cam.target.y);
      // Champ horizontal ≈ 2·d·tan(fov/2)·(16/9) : le train et une marge y tiennent.
      const width = 2 * distance * Math.tan((DEPOT.fov * Math.PI) / 360) * (16 / 9);
      expect(width).toBeGreaterThan(length + 4);
      expect(distance).toBeGreaterThanOrEqual(previous);
      previous = distance;
      // Le centre du train est au milieu de l’image.
      expect(cam.target.x).toBeCloseTo(DEPOT.trainFrontX - length / 2, 6);
    }
  });
});
