import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { CITY_SHOW, CityFireworks, type FireworkSpot } from '../../../src/sky/cityFireworks';

/** Temps (s) des spectacles sur `seconds` secondes, `active` à chaque pas. */
function shows(seed: number, seconds: number, active: (t: number) => boolean) {
  const f = new CityFireworks(createRng(seed));
  const spots: FireworkSpot[] = [];
  const times: number[] = [];
  const all: FireworkSpot[][] = [];
  for (let t = 0; t < seconds; t += 0.1) {
    if (f.update(0.1, active(t), spots)) {
      times.push(t);
      all.push([...spots]);
    }
  }
  return { times, all };
}

describe('Feux d’artifice spontanés en ville la nuit (surprise, GDD §12)', () => {
  it('rien hors de la ville ou de jour', () => {
    expect(shows(1, 300, () => false).times).toEqual([]);
  });

  it('un premier bouquet peu après l’arrivée, puis toutes les 14 à 30 s', () => {
    const { times } = shows(2, 300, () => true);
    expect(times[0]).toBeGreaterThanOrEqual(CITY_SHOW.firstDelay[0] - 0.1);
    expect(times[0]).toBeLessThanOrEqual(CITY_SHOW.firstDelay[1] + 0.1);
    for (let i = 1; i < times.length; i++) {
      const gap = (times[i] as number) - (times[i - 1] as number);
      expect(gap).toBeGreaterThanOrEqual(CITY_SHOW.interval[0] - 0.1);
      expect(gap).toBeLessThanOrEqual(CITY_SHOW.interval[1] + 0.1);
    }
    expect(times.length).toBeGreaterThan(8);
  });

  it('2 à 4 bouquets devant le train, haut dans le ciel', () => {
    const { all } = shows(3, 300, () => true);
    for (const show of all) {
      expect(show.length).toBeGreaterThanOrEqual(CITY_SHOW.count[0]);
      expect(show.length).toBeLessThanOrEqual(CITY_SHOW.count[1]);
      for (const s of show) {
        expect(s.ahead).toBeGreaterThanOrEqual(CITY_SHOW.ahead[0]);
        expect(s.ahead).toBeLessThanOrEqual(CITY_SHOW.ahead[1]);
        expect(Math.abs(s.side)).toBeLessThanOrEqual(CITY_SHOW.side);
        expect(s.height).toBeGreaterThanOrEqual(CITY_SHOW.height[0]);
      }
    }
  });

  it('en quittant la ville puis en y revenant, on repart du premier délai', () => {
    const { times } = shows(4, 60, (t) => t < 20 || t > 40);
    const back = times.filter((t) => t > 40);
    expect(back[0]! - 40).toBeLessThanOrEqual(CITY_SHOW.firstDelay[1] + 0.2);
  });

  it('même graine, mêmes spectacles', () => {
    expect(shows(9, 120, () => true)).toEqual(shows(9, 120, () => true));
  });
});
