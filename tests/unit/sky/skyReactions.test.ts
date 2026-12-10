import { describe, expect, it } from 'vitest';
import { SKY_REACTION, SkyReactions } from '../../../src/sky/skyReactions';

const run = (r: SkyReactions, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) r.update(1 / 60);
};

describe('Lune et Soleil : réactions au clic (V5b)', () => {
  it('la Lune fait un clin d’œil, puis rouvre l’œil', () => {
    const r = new SkyReactions();
    expect(r.react('moon')).toBe(true);
    run(r, 0.1);
    expect(r.winking).toBe(true);
    expect(r.laughing).toBeNull();
    run(r, SKY_REACTION.wink);
    expect(r.winking).toBe(false);
  });

  it('le Soleil rit : le temps du rire avance, puis s’arrête', () => {
    const r = new SkyReactions();
    expect(r.react('sun')).toBe(true);
    run(r, 0.5);
    expect(r.laughing).toBeCloseTo(0.5, 1);
    expect(r.winking).toBe(false);
    run(r, SKY_REACTION.laugh);
    expect(r.laughing).toBeNull();
  });

  it('au moins 10 s entre deux réactions, Lune ou Soleil', () => {
    const r = new SkyReactions();
    expect(r.react('moon')).toBe(true);
    run(r, 5);
    expect(r.react('moon')).toBe(false);
    expect(r.react('sun')).toBe(false);
    run(r, SKY_REACTION.cooldown - 5 + 0.05);
    expect(r.react('sun')).toBe(true);
    expect(r.laughing).toBe(0);
  });
});
