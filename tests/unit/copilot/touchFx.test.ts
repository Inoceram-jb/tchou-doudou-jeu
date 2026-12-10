import { describe, expect, it } from 'vitest';
import { BLINK, blinkGlow, BOING, boingScale, HOP, hopHeight } from '../../../src/copilot/touchFx';

/** « Toucher le monde » (GDD §11) : l'objet fait boing, la maison clignote, le train sautille. */
describe('touchFx', () => {
  it('boing : s’étire puis s’écrase, et revient exactement à sa taille', () => {
    const peaks = [0.02, 0.06, 0.1].map((t) => boingScale(t));
    expect(Math.max(...peaks)).toBeGreaterThan(1.12);
    let min = 1;
    for (let t = 0; t < BOING.seconds; t += 0.01) min = Math.min(min, boingScale(t));
    expect(min).toBeLessThan(0.92);
    expect(boingScale(0)).toBe(1);
    expect(boingScale(BOING.seconds)).toBe(1);
    expect(boingScale(BOING.seconds + 1)).toBe(1);
  });

  it('clignotement : trois éclats, puis la couleur d’origine', () => {
    let flashes = 0;
    let lit = false;
    for (let t = 0; t < BLINK.seconds; t += 0.005) {
      const on = blinkGlow(t) > 1.3;
      if (on && !lit) flashes++;
      lit = on;
    }
    expect(flashes).toBe(3);
    expect(blinkGlow(BLINK.seconds)).toBe(1);
    expect(blinkGlow(0)).toBe(1);
  });

  it('saut du train : petit (moins d’un mètre), retombe sur les rails', () => {
    let max = 0;
    for (let t = 0; t < HOP.seconds; t += 0.01) max = Math.max(max, hopHeight(t));
    expect(max).toBeGreaterThan(0.25);
    expect(max).toBeLessThan(1);
    expect(hopHeight(0)).toBe(0);
    expect(hopHeight(HOP.seconds)).toBe(0);
  });
});
