import { describe, expect, it } from 'vitest';
import { GUST, INTERMITTENT, nextSwell } from '../../../src/audio/swells';

const low = () => 0;
const high = () => 0.999999;
const silence = (s: ReturnType<typeof nextSwell>) => s.wait - (s.rise + s.hold + s.fall);

describe('swells : couches qui montent, tiennent, retombent, puis se taisent', () => {
  it('garde les bouffées du feuillage telles quelles (recette M4)', () => {
    expect(GUST.floor).toBe(0.12);
    expect(nextSwell(GUST, low)).toEqual({ rise: 1.4, hold: 0.4, fall: 2, peak: 0.6, wait: 7.8 });
    const s = nextSwell(GUST, high);
    expect(s.rise).toBeCloseTo(2.4);
    expect(silence(s)).toBeCloseTo(10);
  });

  it('fait entendre les cloches une dizaine de secondes, puis les tait 15 à 40 s', () => {
    expect(INTERMITTENT.floor).toBe(0);
    for (const rand of [low, high]) {
      const s = nextSwell(INTERMITTENT, rand);
      expect(s.hold).toBeGreaterThanOrEqual(6);
      expect(silence(s)).toBeGreaterThanOrEqual(15);
      expect(silence(s)).toBeLessThanOrEqual(40);
    }
  });

  it('tire le hasard dans un ordre fixe : montée, palier, retombée, sommet, pause', () => {
    const draws = [0, 1, 0, 1, 0].values();
    const s = nextSwell(GUST, () => draws.next().value as number);
    expect([s.rise, s.hold, s.fall, s.peak]).toEqual([1.4, 1.4, 2, 1]);
    expect(silence(s)).toBeCloseTo(4);
  });
});
