import { describe, expect, it } from 'vitest';
import { BOING } from '../../../src/copilot/touchFx';
import { createRng } from '../../../src/core/Rng';
import { TrackPath } from '../../../src/track/TrackPath';
import {
  canWater,
  featureBetween,
  FLOWER_GROW,
  FLOWER_OFFSET,
  FLOWER_SETTLED,
  FLOWER_STEP,
  FlowerRing,
  flowerScale,
  flowerSpot,
  SprayRun,
  type WaterContext,
} from '../../../src/wagons/tank';
import { crossingTrack } from '../world/crossingTrack';

const STEP = 1 / 60;
const FINE: WaterContext = {
  feature: false,
  biome: 'countryside',
  pouring: false,
  day: true,
  speed: 8,
};

describe('citerne — où et quand elle arrose (addendum 0.3 §9)', () => {
  it('en campagne, en forêt, en montagne, le jour, au sec, en roulant (en arrière aussi)', () => {
    expect(canWater(FINE)).toBe(true);
    expect(canWater({ ...FINE, biome: 'forest' })).toBe(true);
    expect(canWater({ ...FINE, biome: 'mountain' })).toBe(true);
    expect(canWater({ ...FINE, speed: -3 })).toBe(true);
  });

  it('jamais en ville, sur une pièce spéciale, sous la pluie, hors du plein jour, à l’arrêt', () => {
    expect(canWater({ ...FINE, biome: 'city' })).toBe(false);
    expect(canWater({ ...FINE, feature: true })).toBe(false);
    expect(canWater({ ...FINE, pouring: true })).toBe(false);
    expect(canWater({ ...FINE, day: false })).toBe(false);
    expect(canWater({ ...FINE, speed: 0.5 })).toBe(false);
  });

  it('une pièce spéciale entre deux abscisses : le passage à niveau de 16 à 24 m', () => {
    const path = new TrackPath();
    for (const seg of crossingTrack(0, 1).segments) path.append(seg);
    expect(featureBetween(path, 2, 14)).toBe(false);
    expect(featureBetween(path, 10, 18)).toBe(true);
    expect(featureBetween(path, 30, 20)).toBe(true);
    expect(featureBetween(path, 26, 38)).toBe(false);
  });
});

describe('citerne — les fleurs', () => {
  it('file à nombre fixe : les plus anciennes sont reprises', () => {
    const ring = new FlowerRing(3);
    expect([ring.next(), ring.next(), ring.next(), ring.next(), ring.next()]).toEqual([
      0, 1, 2, 0, 1,
    ]);
    expect(ring.count).toBe(3);
    expect(ring.total).toBe(5);
  });

  it('invisible avant d’éclore, elle pousse, fait boing, puis reste droite', () => {
    const s = { xz: 1, y: 1 };
    expect(flowerScale(-0.2, s)).toEqual({ xz: 0, y: 0 });
    expect(flowerScale(FLOWER_GROW / 2, s).y).toBeCloseTo(0.5, 1);
    let tallest = 0;
    for (let t = FLOWER_GROW; t < FLOWER_SETTLED; t += 0.01) {
      tallest = Math.max(tallest, flowerScale(t, s).y);
    }
    expect(tallest).toBeGreaterThan(1.1);
    expect(flowerScale(FLOWER_SETTLED + 0.01, s)).toEqual({ xz: 1, y: 1 });
    expect(FLOWER_SETTLED).toBeCloseTo(FLOWER_GROW + BOING.seconds, 5);
  });

  it('un jet plante une rangée (une fleur de chaque côté) tous les quelques mètres', () => {
    const run = new SprayRun(3.5);
    let rows = 0;
    let t = 0;
    for (; !run.done; t += STEP) rows += run.step(STEP, 10 * STEP);
    expect(t).toBeCloseTo(3.5, 1);
    expect(rows).toBeGreaterThanOrEqual(Math.floor(35 / FLOWER_STEP));
    expect(rows).toBeLessThanOrEqual(Math.ceil(35 / FLOWER_STEP) + 1);
    // En marche arrière, la distance compte pareil ; immobile, rien ne pousse.
    const back = new SprayRun(1);
    let backRows = 0;
    while (!back.done) backRows += back.step(STEP, -10 * STEP);
    expect(backRows).toBeGreaterThanOrEqual(4);
    const still = new SprayRun(1);
    let stillRows = 0;
    while (!still.done) stillRows += still.step(STEP, 0);
    expect(stillRows).toBe(0);
  });

  it('au bord de la voie, du côté demandé, à 2,6-3,4 m de l’axe', () => {
    const rng = createRng(3);
    // Voie vers +X : la gauche est vers −Z.
    const at = { x: 10, z: 5, heading: 0 };
    for (let i = 0; i < 20; i++) {
      const left = flowerSpot(at, 1, rng);
      expect(5 - left.z).toBeGreaterThanOrEqual(FLOWER_OFFSET[0]);
      expect(5 - left.z).toBeLessThanOrEqual(FLOWER_OFFSET[1]);
      expect(Math.abs(left.x - 10)).toBeLessThan(1);
      const right = flowerSpot(at, -1, rng);
      expect(right.z - 5).toBeGreaterThanOrEqual(FLOWER_OFFSET[0]);
    }
  });
});
