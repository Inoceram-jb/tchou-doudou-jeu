import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import {
  CLOUDS,
  cloudDrift,
  cloudLayout,
  puffCenter,
  skyDirection,
  type CloudSpec,
} from '../../../src/sky/clouds';
import { SKY_BODY_DISTANCE, SUN_DIR } from '../../../src/sky/SkyView';
import { BIOME_DEFS } from '../../../src/world/biomes';
import { HORIZON_RADII } from '../../../src/world/Horizon';

const layout = (seed = 0xc10d): CloudSpec[] => cloudLayout(createRng(seed), [SUN_DIR]);
/** Rayon apparent du Soleil (37,9 m de large à 270 m). */
const SUN_RADIUS = 37.9 / 2 / SKY_BODY_DISTANCE;

/** Centre d'une boule tel que `CloudView` le pose : nuage tourné face à nous, ciel tourné par le vent. */
function rendered(cloud: CloudSpec, i: number, drift: number): Vector3 {
  const dir = skyDirection(cloud.azimuth, cloud.elevation);
  const center = new Vector3(dir.x, dir.y, dir.z).multiplyScalar(CLOUDS.distance);
  const turn = new Quaternion().setFromEuler(new Euler(0, -cloud.azimuth - Math.PI / 2, 0));
  const local = new Matrix4().compose(center, turn, new Vector3(1, 1, 1));
  const puff = cloud.puffs[i]!;
  const p = new Vector3(puff.x, puff.y, puff.z).applyMatrix4(local);
  return p.applyAxisAngle(new Vector3(0, 1, 0), -drift);
}

describe('Nuages du jour (retour de test, 17 novembre 2026)', () => {
  it('toujours les mêmes pour une même graine', () => {
    expect(layout()).toEqual(layout());
    expect(layout(1)).not.toEqual(layout(2));
  });

  it('quelques nuages simples, tout autour du ciel, devant le train compris', () => {
    for (const seed of [1, 2, 3, 0xc10d]) {
      const clouds = layout(seed);
      expect(clouds.length).toBeGreaterThanOrEqual(CLOUDS.count - 2);
      expect(clouds.length).toBeLessThanOrEqual(CLOUDS.count);
      // Devant le train (+X : vues de poursuite et cabine) comme derrière (vues cinématiques).
      expect(clouds.filter((c) => Math.cos(c.azimuth) > 0.7).length).toBeGreaterThanOrEqual(2);
      expect(clouds.filter((c) => Math.cos(c.azimuth) < -0.3).length).toBeGreaterThanOrEqual(2);
      for (const c of clouds) {
        expect(c.puffs.length).toBeGreaterThanOrEqual(4);
        expect(c.puffs.length).toBeLessThanOrEqual(6);
        // Chaque boule mord sur une autre : aucune ne flotte à part.
        for (const p of c.puffs.slice(1)) {
          const touches = c.puffs.some(
            (q) => q !== p && Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < (p.r + q.r) * 0.8,
          );
          expect(touches).toBe(true);
        }
      }
    }
  });

  it('au-dessus de l’horizon, ni trop haut ni posés sur les collines', () => {
    for (const c of layout()) {
      expect(c.elevation).toBeGreaterThanOrEqual(CLOUDS.elevation[0]);
      expect(c.elevation).toBeLessThan(Math.max(CLOUDS.elevation[1], CLOUDS.highElevation[1]));
      // Le bas du nuage (plat, à sa base) reste au-dessus des plus hautes collines hors montagne.
      const hills = Math.max(
        ...Object.values(BIOME_DEFS)
          .filter((b) => !b.hills.peaks)
          .map((b) => b.hills.height),
      );
      expect(c.elevation).toBeGreaterThan(Math.atan(hills / HORIZON_RADII.hills) + 0.01);
    }
  });

  it('devant les collines, derrière le Soleil et la Lune', () => {
    expect(CLOUDS.distance).toBeLessThan(SKY_BODY_DISTANCE - 20);
    expect(CLOUDS.distance).toBeLessThan(HORIZON_RADII.hills - 30);
  });

  it('jamais devant le Soleil, même poussés par le vent (boules telles que dessinées)', () => {
    for (const seed of [1, 2, 3, 4, 5, 0xc10d]) {
      for (const c of layout(seed)) {
        for (const drift of [-CLOUDS.drift, -CLOUDS.drift / 3, 0, CLOUDS.drift / 3, CLOUDS.drift]) {
          c.puffs.forEach((puff, i) => {
            const at = rendered(c, i, drift);
            const logic = puffCenter(c, puff, drift);
            expect(at.distanceTo(new Vector3(logic.x, logic.y, logic.z))).toBeLessThan(1e-6);
            const room = SUN_RADIUS + Math.asin(puff.r / at.length());
            expect(at.angleTo(SUN_DIR)).toBeGreaterThan(room);
          });
        }
      }
    }
  });

  it('le vent les balance doucement, sans fin', () => {
    expect(cloudDrift(0)).toBe(0);
    const samples = Array.from({ length: 200 }, (_, i) => cloudDrift(i * 7));
    expect(Math.max(...samples)).toBeLessThanOrEqual(CLOUDS.drift);
    expect(Math.min(...samples)).toBeGreaterThanOrEqual(-CLOUDS.drift);
    expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(CLOUDS.drift);
  });
});
