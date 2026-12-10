import { describe, expect, it } from 'vitest';
import { BufferStopPrompt, BACK_FORWARD_DELAY_S } from '../../../src/core/BufferStopPrompt';

const STEP = 1 / 60;

/** Avance le temps simulé par pas fixes ; rend le nombre de fois où la voix est partie. */
function run(prompt: BufferStopPrompt, seconds: number): number {
  let voices = 0;
  for (let t = 0; t < seconds - 1e-9; t += STEP) if (prompt.update(STEP)) voices++;
  return voices;
}

describe('BufferStopPrompt (addendum 0.8.1 A2 : le boing, puis la voix)', () => {
  it('au butoir, « Avance » clignote tout de suite, mais la voix attend environ 1 s', () => {
    const prompt = new BufferStopPrompt();
    prompt.hit();
    expect(prompt.hint).toBe(true);
    expect(run(prompt, BACK_FORWARD_DELAY_S - 0.1)).toBe(0);
    expect(run(prompt, 0.2)).toBe(1);
    expect(BACK_FORWARD_DELAY_S).toBeGreaterThanOrEqual(0.8);
    expect(BACK_FORWARD_DELAY_S).toBeLessThanOrEqual(1.2);
  });

  it('la voix ne part qu’une fois, et « Avance » clignote jusqu’au prochain A', () => {
    const prompt = new BufferStopPrompt();
    prompt.hit();
    expect(run(prompt, 5)).toBe(1);
    expect(prompt.hint).toBe(true);
    prompt.accelerate();
    expect(prompt.hint).toBe(false);
  });

  it('si l’enfant repart avant, la voix ne part pas', () => {
    const prompt = new BufferStopPrompt();
    prompt.hit();
    run(prompt, 0.5);
    prompt.accelerate();
    expect(run(prompt, 5)).toBe(0);
    expect(prompt.hint).toBe(false);
  });

  it('sans butoir, rien', () => {
    const prompt = new BufferStopPrompt();
    expect(prompt.hint).toBe(false);
    expect(run(prompt, 5)).toBe(0);
  });

  it('un second butoir avant la voix : une seule voix, 1 s après le dernier', () => {
    const prompt = new BufferStopPrompt();
    prompt.hit();
    run(prompt, 0.6);
    prompt.hit();
    expect(run(prompt, BACK_FORWARD_DELAY_S - 0.1)).toBe(0);
    expect(run(prompt, 5)).toBe(1);
  });
});
