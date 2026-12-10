import { describe, expect, it } from 'vitest';
import { SLEIGH_BELLS, sleighBellHits } from '../../../src/audio/sleighBells';

describe('Grelots du traîneau en synthèse (addendum 0.8.1, B)', () => {
  it('des secousses sur un rythme de galop, pendant toute la traversée sonore', () => {
    const hits = sleighBellHits();
    expect(hits.length).toBeGreaterThan(12);
    expect(hits[0]?.at).toBe(0);
    expect(hits.at(-1)!.at).toBeLessThan(SLEIGH_BELLS.seconds + 0.25);
    for (let i = 1; i < hits.length; i++) expect(hits[i]!.at).toBeGreaterThan(hits[i - 1]!.at);
  });

  it('ils montent, puis s’éloignent', () => {
    const hits = sleighBellHits();
    const loudest = Math.max(...hits.map((h) => h.level));
    const middle = hits.reduce((a, h) =>
      Math.abs(h.at - SLEIGH_BELLS.seconds / 2) < Math.abs(a.at - SLEIGH_BELLS.seconds / 2) ? h : a,
    );
    expect(hits[0]!.level).toBeLessThan(loudest / 2);
    expect(hits.at(-1)!.level).toBeLessThan(loudest / 2);
    expect(middle.level).toBeGreaterThan(loudest / 2);
  });
});
