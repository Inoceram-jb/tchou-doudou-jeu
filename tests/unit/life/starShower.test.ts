import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { STAR_SHOWER, StarShower } from '../../../src/life/StarShower';
import { SHOOTING_STAR } from '../../../src/life/shootingStar';

/** Le ciel n'a qu'une étoile filante à la fois : `launch` refuse tant qu'elle file. */
function sky() {
  const launches: { at: number; side: 1 | -1 }[] = [];
  let now = 0;
  let busyUntil = 0;
  const launch = (side: 1 | -1) => {
    if (now < busyUntil) return false;
    launches.push({ at: now, side });
    busyUntil = now + SHOOTING_STAR.seconds;
    return true;
  };
  const run = (shower: StarShower, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      now += 1 / 60;
      shower.update(1 / 60, launch);
    }
  };
  return { launches, run };
}

describe('Pluie d’étoiles filantes de la Lune (V5b)', () => {
  it('3 à 5 étoiles, l’une après l’autre, de part et d’autre', () => {
    const counts = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const shower = new StarShower(createRng(seed));
      const t = sky();
      shower.start();
      t.run(shower, 20);
      const n = t.launches.length;
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(5);
      counts.add(n);
      expect(shower.launched).toBe(n);
      for (let i = 1; i < n; i++) {
        const gap = t.launches[i]!.at - t.launches[i - 1]!.at;
        expect(gap).toBeGreaterThanOrEqual(STAR_SHOWER.gap - 1e-6);
        expect(t.launches[i]!.side).toBe(-t.launches[i - 1]!.side);
      }
    }
    expect([...counts].sort()).toEqual([3, 4, 5]);
  });

  it('toute la pluie tient dans les 10 s entre deux clins d’œil', () => {
    const shower = new StarShower(createRng(3));
    const t = sky();
    shower.start();
    t.run(shower, 10);
    expect(t.launches.length).toBe(shower.launched);
    t.run(shower, 30);
    expect(t.launches.length).toBe(shower.launched);
  });

  it('sans clic, pas d’étoile', () => {
    const shower = new StarShower(createRng(3));
    const t = sky();
    t.run(shower, 10);
    expect(t.launches).toEqual([]);
  });
});
