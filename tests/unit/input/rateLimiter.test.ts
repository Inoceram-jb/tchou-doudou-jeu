import { describe, expect, it } from 'vitest';
import { RateLimiter } from '../../../src/input/RateLimiter';

describe('RateLimiter (anti button mashing)', () => {
  it('accepte le premier appui puis refuse ceux qui arrivent avant l’intervalle', () => {
    const limiter = new RateLimiter<'whistle'>({ whistle: 800 });
    expect(limiter.tryConsume('whistle', 0)).toBe(true);
    expect(limiter.tryConsume('whistle', 100)).toBe(false);
    expect(limiter.tryConsume('whistle', 799)).toBe(false);
    expect(limiter.tryConsume('whistle', 800)).toBe(true);
  });

  it('un appui refusé ne repousse pas la fenêtre', () => {
    const limiter = new RateLimiter<'notch'>({ notch: 250 });
    expect(limiter.tryConsume('notch', 0)).toBe(true);
    for (let t = 10; t < 250; t += 10) expect(limiter.tryConsume('notch', t)).toBe(false);
    expect(limiter.tryConsume('notch', 250)).toBe(true);
  });

  it('spammer 10 fois par seconde pendant 4 s ne laisse passer qu’un appui toutes les 0,8 s', () => {
    const limiter = new RateLimiter<'whistle'>({ whistle: 800 });
    let accepted = 0;
    for (let t = 0; t < 4000; t += 100) if (limiter.tryConsume('whistle', t)) accepted++;
    expect(accepted).toBe(5);
  });

  it('les clés sont indépendantes', () => {
    const limiter = new RateLimiter<'a' | 'b'>({ a: 500, b: 500 });
    expect(limiter.tryConsume('a', 0)).toBe(true);
    expect(limiter.tryConsume('b', 1)).toBe(true);
    expect(limiter.tryConsume('a', 2)).toBe(false);
  });

  it('une clé sans intervalle configuré passe toujours', () => {
    const limiter = new RateLimiter<'a' | 'free'>({ a: 500 });
    expect(limiter.tryConsume('free', 0)).toBe(true);
    expect(limiter.tryConsume('free', 0)).toBe(true);
  });

  it('reset() oublie l’historique', () => {
    const limiter = new RateLimiter<'a'>({ a: 500 });
    limiter.tryConsume('a', 0);
    limiter.reset();
    expect(limiter.tryConsume('a', 1)).toBe(true);
  });
});
