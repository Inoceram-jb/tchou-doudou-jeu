import { describe, expect, it } from 'vitest';
import { CrossingBell, RING_SECONDS } from '../../../src/audio/CrossingBell';

const STEP = 1 / 60;

/** Fait sonner pendant `seconds` ; renvoie les niveaux des coups de cloche. */
function run(
  bell: CrossingBell,
  seconds: number,
  distance: number | null,
  speed = 8,
): { t: number; level: number }[] {
  const dings: { t: number; level: number }[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    const level = bell.update(STEP, distance, speed);
    if (level > 0) dings.push({ t, level });
  }
  return dings;
}

describe('Sonnerie du passage à niveau (retour de recette)', () => {
  it('aucun passage fermé : silence', () => {
    expect(run(new CrossingBell(), 3, null)).toEqual([]);
  });

  it('un coup dès que les feux clignotent, puis au rythme des feux', () => {
    const dings = run(new CrossingBell(), 2, 30);
    expect(dings[0]?.t).toBe(0);
    expect(dings.length).toBe(Math.floor(2 / RING_SECONDS) + 1);
    const gap = (dings[1]?.t ?? 0) - (dings[0]?.t ?? 0);
    expect(gap).toBeCloseTo(RING_SECONDS, 1);
  });

  it('plus fort tout près du passage, encore audible de loin', () => {
    const level = (d: number): number => run(new CrossingBell(), 0.1, d)[0]?.level ?? 0;
    expect(level(5)).toBeCloseTo(1, 5);
    expect(level(45)).toBeLessThan(level(15));
    expect(level(45)).toBeGreaterThan(0.2);
    expect(level(200)).toBeGreaterThan(0.1);
  });

  it('le passage se rouvre : la sonnerie s’arrête, et repart du début à la fois suivante', () => {
    const bell = new CrossingBell();
    run(bell, 0.2, 20);
    expect(run(bell, 1, null)).toEqual([]);
    expect(run(bell, 0.05, 20)).toHaveLength(1);
  });

  it('train arrêté devant le passage : la sonnerie s’éteint au bout de quelques secondes', () => {
    const bell = new CrossingBell();
    const first = run(bell, 5, 20, 0);
    expect(first.length).toBeGreaterThan(5);
    const levels = run(bell, 10, 20, 0).map((d) => d.level);
    expect(Math.min(...levels)).toBeLessThan(0.3);
    expect(run(bell, 5, 20, 0)).toEqual([]);
    // Il repart : elle reprend.
    expect(run(bell, 1, 20, 4).length).toBeGreaterThan(0);
  });
});
