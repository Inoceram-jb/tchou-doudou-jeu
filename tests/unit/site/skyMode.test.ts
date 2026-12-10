import { describe, expect, it } from 'vitest';
import { isNightAt } from '../../../src/site/skyMode';

/** Page d'accueil (addendum 0.5 B3) : la nuit selon l'heure locale du visiteur, de 20 h à 7 h. */
describe('jour ou nuit au départ', () => {
  it('la nuit de 20 h à 7 h', () => {
    expect(isNightAt(new Date(2026, 10, 26, 20, 0))).toBe(true);
    expect(isNightAt(new Date(2026, 10, 26, 23, 59))).toBe(true);
    expect(isNightAt(new Date(2026, 10, 27, 0, 0))).toBe(true);
    expect(isNightAt(new Date(2026, 10, 27, 6, 59))).toBe(true);
  });

  it('le jour de 7 h à 20 h', () => {
    expect(isNightAt(new Date(2026, 10, 26, 7, 0))).toBe(false);
    expect(isNightAt(new Date(2026, 10, 26, 12, 0))).toBe(false);
    expect(isNightAt(new Date(2026, 10, 26, 19, 59))).toBe(false);
  });
});
