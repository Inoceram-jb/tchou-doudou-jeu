import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import {
  FIREFLY_COUNT,
  FIREFLY_RADIUS,
  FireflyField,
  fireflyStrength,
  fireflyWeight,
} from '../../../src/life/fireflies';

describe('Lucioles (GDD §6.3, §6.4) : la nuit, en forêt', () => {
  it('seulement la nuit et en forêt', () => {
    expect(fireflyStrength(1, 0)).toBe(0);
    expect(fireflyStrength(0, 1)).toBe(0);
    expect(fireflyStrength(1, 0.3)).toBe(0);
    expect(fireflyStrength(1, 1)).toBe(1);
    expect(fireflyStrength(0.5, 1)).toBeCloseTo(0.5, 6);
    const dusk = fireflyStrength(1, 0.6);
    expect(dusk).toBeGreaterThan(0);
    expect(dusk).toBeLessThan(1);
  });

  it('le mélange de biomes donne exactement le poids de la forêt (biomes déclaratifs)', () => {
    const w = { countryside: 0.3, forest: 0.7, mountain: 0, city: 0, desert: 0, sea: 0, candy: 0 };
    expect(fireflyWeight(w)).toBe(w.forest);
    expect(
      fireflyWeight({
        countryside: 0.1,
        forest: 0.123456789,
        mountain: 0.776543211,
        city: 0,
        desert: 0,
        sea: 0,
        candy: 0,
      }),
    ).toBe(0.123456789);
    expect(
      fireflyWeight({ countryside: 0, forest: 0, mountain: 0.5, city: 0.5, desert: 0, sea: 0, candy: 0 }),
    ).toBe(0);
  });

  it('toujours autour du train, mais fixes dans le monde (le train passe au milieu)', () => {
    const field = new FireflyField(createRng(1));
    const p = { x: 0, z: 0, glow: 0, cell: 0 };
    for (const cx of [0, 137.5, 1000.2, -42]) {
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        field.position(i, 3.7, cx, 50, p);
        expect(Math.abs(p.x - cx)).toBeLessThanOrEqual(FIREFLY_RADIUS + 2);
        expect(Math.abs(p.z - 50)).toBeLessThanOrEqual(FIREFLY_RADIUS + 2);
        expect(p.glow).toBeGreaterThanOrEqual(0);
        expect(p.glow).toBeLessThanOrEqual(1);
      }
    }
    // Le train avance d'un mètre : une luciole qui ne change pas de case n'a pas bougé.
    const a = { x: 0, z: 0, glow: 0, cell: 0 };
    const b = { x: 0, z: 0, glow: 0, cell: 0 };
    let same = 0;
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      field.position(i, 2, 10, 0, a);
      field.position(i, 2, 11, 0, b);
      if (a.cell === b.cell) {
        same++;
        expect(b.x).toBeCloseTo(a.x, 9);
        expect(b.z).toBeCloseTo(a.z, 9);
      }
    }
    expect(same).toBeGreaterThan(FIREFLY_COUNT * 0.9);
  });

  it('elles clignotent doucement et ne s’allument pas toutes en même temps', () => {
    const field = new FireflyField(createRng(2));
    const p = { x: 0, z: 0, glow: 0, cell: 0 };
    let lit = 0;
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      field.position(i, 5, 0, 0, p);
      if (p.glow > 0.5) lit++;
    }
    expect(lit).toBeGreaterThan(0);
    expect(lit).toBeLessThan(FIREFLY_COUNT);
  });
});
