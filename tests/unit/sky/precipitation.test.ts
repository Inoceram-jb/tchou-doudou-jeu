import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import {
  FALL_STYLES,
  PRECIP_BOX,
  PRECIP_COUNT,
  PrecipitationField,
  precipitationCount,
  type Drop,
} from '../../../src/sky/precipitation';

const field = (seed = 3): PrecipitationField =>
  new PrecipitationField(createRng(seed).fork('weatherView'));
const drop = (): Drop => ({ x: 0, y: 0, z: 0 });

describe('Gouttes et flocons (addendum 0.3 §4) : un volume qui suit la caméra', () => {
  it('chaque particule reste dans la boîte centrée sur la caméra, où qu’elle aille', () => {
    const f = field();
    const p = drop();
    for (const [cx, cy, cz] of [
      [0, 0, 0],
      [1234.5, 7, -88.2],
      [-5000, 30, 9999],
    ] as const) {
      for (const fallen of [0, 3.3, 250, 1e5]) {
        for (let i = 0; i < PRECIP_COUNT; i += 7) {
          f.position(i, fallen, 12.5, FALL_STYLES.snow, cx, cy, cz, p);
          expect(Math.abs(p.x - cx)).toBeLessThanOrEqual(PRECIP_BOX.half + FALL_STYLES.snow.sway);
          expect(Math.abs(p.z - cz)).toBeLessThanOrEqual(PRECIP_BOX.half + FALL_STYLES.snow.sway);
          expect(p.y).toBeGreaterThanOrEqual(cy - PRECIP_BOX.below);
          expect(p.y).toBeLessThanOrEqual(cy + PRECIP_BOX.above);
        }
      }
    }
  });

  it('elle tombe : plus bas à mesure que la chute avance, puis reparaît en haut', () => {
    const f = field();
    const p = drop();
    let wraps = 0;
    let before = f.position(0, 0, 0, FALL_STYLES.rain, 0, 0, 0, p).y;
    for (let fallen = 0.5; fallen < 100; fallen += 0.5) {
      const y = f.position(0, fallen, 0, FALL_STYLES.rain, 0, 0, 0, p).y;
      if (y > before) wraps++;
      else expect(before - y).toBeGreaterThan(0.2);
      before = y;
    }
    expect(wraps).toBeGreaterThanOrEqual(2);
  });

  it('la caméra avance : les particules restent à leur place dans le monde', () => {
    const f = field();
    const a = drop();
    const b = drop();
    let still = 0;
    for (let i = 0; i < 200; i++) {
      f.position(i, 10, 0, FALL_STYLES.rain, 100, 5, 100, a);
      f.position(i, 10, 0, FALL_STYLES.rain, 101, 5, 100.5, b);
      if (Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6) still++;
    }
    // Seules celles qui sortent de la boîte reparaissent de l'autre côté.
    expect(still).toBeGreaterThan(180);
  });

  it('la pluie tombe droit et vite, la neige lentement en se balançant', () => {
    expect(FALL_STYLES.rain.speed).toBeGreaterThan(FALL_STYLES.snow.speed * 4);
    expect(FALL_STYLES.snow.speed).toBeLessThan(3);
    const f = field();
    const p = drop();
    const xs = new Set<number>();
    for (let t = 0; t < 6; t += 0.5) xs.add(f.position(4, 0, t, FALL_STYLES.snow, 0, 0, 0, p).x);
    expect(xs.size).toBeGreaterThan(6);
    const straight = new Set<number>();
    for (let t = 0; t < 6; t += 0.5)
      straight.add(f.position(4, 0, t, FALL_STYLES.rain, 0, 0, 0, p).x);
    expect(straight.size).toBe(1);
  });

  it('même seed ⇒ mêmes particules, bien réparties dans la boîte', () => {
    const a = field(5);
    const b = field(5);
    const c = field(6);
    const pa = drop();
    const pb = drop();
    let same = 0;
    let differs = 0;
    let high = 0;
    let left = 0;
    for (let i = 0; i < PRECIP_COUNT; i++) {
      a.position(i, 1, 1, FALL_STYLES.rain, 0, 0, 0, pa);
      b.position(i, 1, 1, FALL_STYLES.rain, 0, 0, 0, pb);
      if (pa.x === pb.x && pa.y === pb.y && pa.z === pb.z) same++;
      c.position(i, 1, 1, FALL_STYLES.rain, 0, 0, 0, pb);
      if (pa.x !== pb.x) differs++;
      if (pa.y > (PRECIP_BOX.above - PRECIP_BOX.below) / 2) high++;
      if (pa.x < 0) left++;
    }
    expect(same).toBe(PRECIP_COUNT);
    expect(differs).toBeGreaterThan(PRECIP_COUNT * 0.9);
    expect(high / PRECIP_COUNT).toBeGreaterThan(0.4);
    expect(high / PRECIP_COUNT).toBeLessThan(0.6);
    expect(left / PRECIP_COUNT).toBeGreaterThan(0.4);
    expect(left / PRECIP_COUNT).toBeLessThan(0.6);
  });

  it('moins de particules quand la qualité baisse, jamais aucune', () => {
    expect(precipitationCount(1)).toBe(PRECIP_COUNT);
    expect(precipitationCount(0.6)).toBeLessThan(PRECIP_COUNT);
    expect(precipitationCount(0.25)).toBeLessThan(precipitationCount(0.6));
    expect(precipitationCount(0)).toBeGreaterThan(100);
    expect(precipitationCount(2)).toBe(PRECIP_COUNT);
  });
});
