import { describe, expect, it } from 'vitest';
import { SHADES, SunShades } from '../../../src/sky/sunShades';
import { BIOMES } from '../../../src/world/biomeIds';
import { BIOME_DEFS } from '../../../src/world/biomes';

const STEP = 1 / 60;

function run(shades: SunShades, seconds: number, weight: number, laughing = false): void {
  for (let t = 0; t < seconds; t += STEP) shades.update(STEP, weight, laughing);
}

describe('Le Soleil à lunettes, en mer (addendum 0.4, jalon D)', () => {
  it('seule la mer lui met des lunettes', () => {
    for (const id of BIOMES) expect(BIOME_DEFS[id].sunShades ?? 0, id).toBe(id === 'sea' ? 1 : 0);
  });

  it('hors de la mer, pas de lunettes', () => {
    const shades = new SunShades();
    run(shades, 2, 0);
    expect(shades.opacity).toBe(0);
  });

  it('en entrant dans la mer, elles descendent du ciel et se posent sur ses yeux', () => {
    const shades = new SunShades();
    const lifts: number[] = [];
    // Le mélange des biomes monte de 0 à 1 en ≈ 6 s.
    for (let t = 0; t <= 6; t += STEP) {
      shades.update(STEP, Math.min(1, t / 6), false);
      lifts.push(shades.lift);
    }
    expect(lifts[0]).toBeGreaterThan(0.6);
    for (let i = 1; i < lifts.length; i++)
      expect(lifts[i]).toBeLessThanOrEqual(lifts[i - 1]! + 1e-9);
    expect(shades.lift).toBeCloseTo(0, 3);
    expect(shades.opacity).toBe(1);
  });

  it('quand il rit, il les remonte sur son front, puis les remet', () => {
    const shades = new SunShades();
    run(shades, 1, 1);
    run(shades, 0.6, 1, true);
    expect(shades.lift).toBeGreaterThan(SHADES.forehead * 0.8);
    expect(shades.lift).toBeLessThan(SHADES.forehead * 1.2);
    run(shades, 1.5, 1, false);
    expect(shades.lift).toBeCloseTo(0, 2);
  });

  it('en quittant la mer, elles remontent et s’effacent', () => {
    const shades = new SunShades();
    run(shades, 1, 1);
    run(shades, 1, 0.5);
    expect(shades.lift).toBeGreaterThan(0.1);
    run(shades, 1, 0);
    expect(shades.opacity).toBe(0);
  });
});
