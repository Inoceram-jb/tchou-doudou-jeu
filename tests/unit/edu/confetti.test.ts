import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { Confetti } from '../../../src/edu/Confetti';

describe('Confetti', () => {
  it('compte les morceaux lancés, même une fois retombés (e2e sans course)', () => {
    const confetti = new Confetti(createRng(1), 50);
    confetti.burst(0, 0, 0, 30);
    confetti.firework(0, 0, 0, 40);
    expect(confetti.spawnedCount).toBe(70);
    confetti.update(10);
    expect(confetti.liveCount).toBe(0);
    expect(confetti.spawnedCount).toBe(70);
  });
});
