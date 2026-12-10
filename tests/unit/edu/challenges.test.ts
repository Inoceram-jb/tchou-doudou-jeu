import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import {
  ColorChallenge,
  CountChallenge,
  countAnimalFor,
  type CountEvent,
} from '../../../src/edu/challenges';

const STEP = 1 / 60;

describe('Défi « Combien ? » (GDD §10.2)', () => {
  it('« On compte ? », puis les animaux apparaissent un par un, comptés, puis « Trois moutons ! »', () => {
    const c = new CountChallenge('sheep', 3);
    const events: { t: number; e: CountEvent }[] = [];
    for (let t = 0; t < 20; t += STEP) for (const e of c.update(STEP)) events.push({ t, e });
    expect(events.map((x) => x.e)).toEqual([
      { type: 'ask' },
      { type: 'appear', n: 1 },
      { type: 'appear', n: 2 },
      { type: 'appear', n: 3 },
      { type: 'result', n: 3 },
      { type: 'end' },
    ]);
    const appear = events.filter((x) => x.e.type === 'appear').map((x) => x.t);
    expect(appear[0]).toBeGreaterThan(1);
    expect((appear[1] as number) - (appear[0] as number)).toBeGreaterThan(0.7);
    expect(c.done).toBe(true);
  });

  it('seulement à la campagne et en forêt, avec les animaux du biome', () => {
    const rng = createRng(3);
    for (let i = 0; i < 50; i++) {
      expect(['sheep', 'cow', 'chicken']).toContain(countAnimalFor('countryside', rng));
      expect(['rabbit', 'deer']).toContain(countAnimalFor('forest', rng));
    }
    expect(countAnimalFor('city', rng)).toBeNull();
    expect(countAnimalFor('mountain', rng)).toBeNull();
  });
});

describe('Défi « Où est… ? » (GDD §10.2) : toujours une fête', () => {
  it('siffler près de la maison : grosse fête', () => {
    const c = new ColorChallenge(500, 'tomato');
    expect(c.start()).toEqual({ type: 'ask' });
    expect(c.whistle(300)).toBeNull();
    expect(c.whistle(470)).toEqual({ type: 'found' });
    // Une seule fête.
    expect(c.whistle(475)).toBeNull();
    expect(c.update(520)).toBeNull();
    expect(c.done).toBe(true);
  });

  it('sans siffler : une fête quand même, au passage', () => {
    const c = new ColorChallenge(500, 'sky');
    c.start();
    expect(c.update(480)).toBeNull();
    expect(c.update(515)).toEqual({ type: 'passed' });
    expect(c.done).toBe(true);
  });

  it('la maison pulse doucement en approchant', () => {
    const c = new ColorChallenge(500, 'sun');
    c.start();
    c.update(200);
    expect(c.pulsing).toBe(false);
    c.update(400);
    expect(c.pulsing).toBe(true);
  });
});
