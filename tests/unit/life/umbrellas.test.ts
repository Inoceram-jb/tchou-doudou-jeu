import { describe, expect, it } from 'vitest';
import { AGENT_KINDS } from '../../../src/life/agentKinds';
import { carriesUmbrella, UMBRELLA, umbrellaColor, Umbrellas } from '../../../src/life/umbrellas';

const STEP = 1 / 60;
const SEEDS = Array.from({ length: 200 }, (_, i) => (i * 2654435761) >>> 0);

function run(u: Umbrellas, seconds: number, raining: boolean): void {
  for (let t = 0; t < seconds; t += STEP) u.update(STEP, raining);
}

describe('Parapluies (addendum 0.3 §5) : qui en porte un', () => {
  it('les piétons et les enfants ; ni le fermier (il a son chapeau), ni les animaux', () => {
    expect(AGENT_KINDS.filter(carriesUmbrella)).toEqual(['pedestrian', 'child']);
    expect(carriesUmbrella('farmer')).toBe(false);
    expect(carriesUmbrella('cow')).toBe(false);
  });

  it('la couleur de chacun est fixe, dans la palette, et variée', () => {
    const seen = new Set<number>();
    for (const seed of SEEDS) {
      const c = umbrellaColor(seed);
      expect(c).toBe(umbrellaColor(seed));
      expect(Number.isInteger(c)).toBe(true);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThan(UMBRELLA.colors);
      seen.add(c);
    }
    expect(seen.size).toBe(UMBRELLA.colors);
  });
});

describe('Parapluies : quand ils s’ouvrent', () => {
  it('fermés par temps clair', () => {
    const u = new Umbrellas();
    run(u, 5, false);
    for (const seed of SEEDS) expect(u.openness(seed)).toBe(0);
    expect(u.anyOpen).toBe(false);
  });

  it('l’averse commence : ils s’ouvrent l’un après l’autre, tous ouverts en 2 s', () => {
    const u = new Umbrellas();
    run(u, 0.6, true);
    const early = SEEDS.map((s) => u.openness(s));
    expect(early.some((o) => o > 0)).toBe(true);
    expect(early.some((o) => o === 0)).toBe(true);
    expect(u.anyOpen).toBe(true);
    run(u, UMBRELLA.stagger + UMBRELLA.open, true);
    for (const seed of SEEDS) expect(u.openness(seed)).toBe(1);
    expect(UMBRELLA.stagger + UMBRELLA.open).toBeLessThanOrEqual(2);
  });

  it('chacun s’ouvre sans à-coup (de 0 à 1, jamais en arrière)', () => {
    const u = new Umbrellas();
    const seed = SEEDS[17] as number;
    let before = 0;
    let steps = 0;
    for (let t = 0; t < 3; t += STEP) {
      u.update(STEP, true);
      const o = u.openness(seed);
      expect(o).toBeGreaterThanOrEqual(before);
      expect(o - before).toBeLessThan(0.1);
      if (o > 0 && o < 1) steps++;
      before = o;
    }
    expect(before).toBe(1);
    expect(steps).toBeGreaterThan(10);
  });

  it('l’éclaircie : ils se referment tous', () => {
    const u = new Umbrellas();
    run(u, 5, true);
    run(u, 0.6, false);
    expect(SEEDS.some((s) => u.openness(s) < 1)).toBe(true);
    run(u, UMBRELLA.stagger + UMBRELLA.open, false);
    for (const seed of SEEDS) expect(u.openness(seed)).toBe(0);
    expect(u.anyOpen).toBe(false);
  });

  it('un piéton qui arrive en pleine averse a déjà son parapluie ouvert', () => {
    const u = new Umbrellas();
    run(u, 10, true);
    expect(u.openness(123456789)).toBe(1);
  });
});
