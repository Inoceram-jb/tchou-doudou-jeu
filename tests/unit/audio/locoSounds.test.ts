import { describe, expect, it } from 'vitest';
import { WHISTLES } from '../../../src/audio/locoSounds';
import { LOCO_IDS } from '../../../src/train/catalog';

describe('Sifflets des locomotives (GDD §8.1)', () => {
  it('chaque loco a son propre son', () => {
    for (const id of LOCO_IDS) expect(typeof WHISTLES[id]).toBe('function');
    expect(new Set(LOCO_IDS.map((id) => WHISTLES[id])).size).toBe(LOCO_IDS.length);
  });
});
