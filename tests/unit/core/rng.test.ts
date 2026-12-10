import { describe, expect, it } from 'vitest';
import { createRng, hashString } from '../../../src/core/Rng';

const draw = (seed: number, n: number): number[] => {
  const rng = createRng(seed);
  return Array.from({ length: n }, () => rng.next());
};

describe('Rng (mulberry32 seedé)', () => {
  it('même seed ⇒ même suite', () => {
    expect(draw(42, 100)).toEqual(draw(42, 100));
  });

  it('seeds différentes ⇒ suites différentes', () => {
    expect(draw(1, 10)).not.toEqual(draw(2, 10));
  });

  it('next() reste dans [0, 1)', () => {
    for (const v of draw(7, 10_000)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('int(min, max) est inclusif et couvre toutes les valeurs', () => {
    const rng = createRng(3);
    const seen = new Set<number>();
    for (let i = 0; i < 2_000; i++) {
      const v = rng.int(1, 6);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('range(min, max) reste dans [min, max)', () => {
    const rng = createRng(9);
    for (let i = 0; i < 1_000; i++) {
      const v = rng.range(45, 90);
      expect(v).toBeGreaterThanOrEqual(45);
      expect(v).toBeLessThan(90);
    }
  });

  it('pick() renvoie un élément du tableau et refuse un tableau vide', () => {
    const rng = createRng(5);
    const items = ['rouge', 'bleu', 'jaune'] as const;
    for (let i = 0; i < 100; i++) expect(items).toContain(rng.pick(items));
    expect(() => rng.pick([])).toThrow();
  });

  it('weighted() respecte les poids et ne tire jamais un poids nul', () => {
    const rng = createRng(11);
    const counts = { a: 0, b: 0, never: 0 };
    const table = [
      { item: 'a' as const, weight: 3 },
      { item: 'b' as const, weight: 1 },
      { item: 'never' as const, weight: 0 },
    ];
    for (let i = 0; i < 20_000; i++) counts[rng.weighted(table)]++;
    expect(counts.never).toBe(0);
    expect(counts.a / counts.b).toBeGreaterThan(2.6);
    expect(counts.a / counts.b).toBeLessThan(3.4);
    expect(() => rng.weighted([{ item: 'x', weight: 0 }])).toThrow();
  });

  it('chance(p) : 0 jamais, 1 toujours', () => {
    const rng = createRng(13);
    for (let i = 0; i < 100; i++) {
      expect(rng.chance(0)).toBe(false);
      expect(rng.chance(1)).toBe(true);
    }
  });

  describe('fork(label)', () => {
    it('est déterministe : même seed + même label ⇒ même sous-flux', () => {
      const a = createRng(42).fork('junction:3:left');
      const b = createRng(42).fork('junction:3:left');
      expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
    });

    it('ne dépend pas des tirages déjà faits par le parent', () => {
      const fresh = createRng(42);
      const used = createRng(42);
      for (let i = 0; i < 50; i++) used.next();
      expect(fresh.fork('chunk:1:2').next()).toBe(used.fork('chunk:1:2').next());
    });

    it('ne fait pas avancer le parent', () => {
      const a = createRng(42);
      const b = createRng(42);
      a.fork('x');
      expect(a.next()).toBe(b.next());
    });

    it('labels différents ⇒ sous-flux différents', () => {
      const rng = createRng(42);
      expect(rng.fork('left').next()).not.toBe(rng.fork('right').next());
    });
  });
});

describe('hashString', () => {
  it('donne un entier 32 bits non signé stable', () => {
    const h = hashString('Basile', 0);
    expect(h).toBe(hashString('Basile', 0));
    expect(Number.isInteger(h)).toBe(true);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(2 ** 32);
  });

  it('dépend du texte et de la graine', () => {
    expect(hashString('a', 0)).not.toBe(hashString('b', 0));
    expect(hashString('a', 0)).not.toBe(hashString('a', 1));
  });
});
