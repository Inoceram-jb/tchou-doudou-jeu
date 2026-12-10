import { describe, expect, it } from 'vitest';
import { CAR_HORNS } from '../../../src/audio/carHorns';

const top = (voice: keyof typeof CAR_HORNS): number =>
  Math.max(...CAR_HORNS[voice].notes.flatMap((n) => n.freqs));

describe('Klaxons des petites voitures (addendum 0.3 §8)', () => {
  it('les voitures en attente : « pouet-pouet », deux fois la même note', () => {
    const [a, b] = CAR_HORNS.crossing.notes;
    expect(CAR_HORNS.crossing.notes).toHaveLength(2);
    expect(a!.freqs).toEqual(b!.freqs);
  });

  it('celles du wagon répondent sur deux tons, plus aigus, et le tout reste bref', () => {
    const [a, b] = CAR_HORNS.wagon.notes;
    expect(CAR_HORNS.wagon.notes).toHaveLength(2);
    expect(Math.max(...a!.freqs)).toBeGreaterThan(Math.max(...b!.freqs));
    expect(top('wagon')).toBeGreaterThan(top('crossing'));
    for (const voice of ['crossing', 'wagon'] as const) {
      const last = CAR_HORNS[voice].notes.at(-1)!;
      expect(last.start + last.dur).toBeLessThan(0.7);
    }
  });
});
