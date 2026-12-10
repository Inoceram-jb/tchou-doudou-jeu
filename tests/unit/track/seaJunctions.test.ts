import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import type { Side } from '../../../src/track/Junction';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import { TrackStreamer } from '../../../src/track/TrackStreamer';
import { RARE_BIOMES } from '../../../src/world/biomes';
import type { BiomeId } from '../../../src/world/biomeIds';
import { SEA_ENTRY_MIN_Y } from '../../../src/world/sea';

interface Offer {
  readonly biome: BiomeId;
  /** Hauteur de la voie à la pointe. */
  readonly y: number;
}

/**
 * Comme `desertJunctions` : la vraie chaîne de la voie, l'enfant prend la branche nouvelle une
 * fois sur deux.
 */
function session(seed: number, junctions = 14): Offer[] {
  const root = createRng(seed);
  const child = createRng(seed).fork('child');
  const path = new TrackPath();
  const streamer = new TrackStreamer(path, {
    generator: new TrackGenerator(root.fork('track'), { biome: 'countryside' }),
    junctions: { rng: root.fork('junctions') },
    stations: { rng: root.fork('stations') },
  });
  streamer.setRareBiomes(RARE_BIOMES);
  let current: BiomeId = 'countryside';
  const offers: Offer[] = [];
  for (let guard = 0; offers.length < junctions; guard++) {
    if (guard > 10_000) throw new Error('la voie ne progresse plus');
    const pending = streamer.pendingJunction;
    if (pending) {
      const fresh: Side = pending.branches.left.biome !== current ? 'left' : 'right';
      const side: Side = child.chance(0.5) ? fresh : fresh === 'left' ? 'right' : 'left';
      offers.push({ biome: pending.branches[fresh].biome, y: pending.y });
      current = pending.branches[side].biome;
      streamer.resolve(side);
    } else streamer.update(path.endS, path.endS - 20);
  }
  return offers;
}

describe('La mer aux aiguillages (addendum 0.4, jalon C)', () => {
  it('proposée ≈ 1 fois en 14 aiguillages (200 sessions), jamais à l’aiguillage 0', () => {
    const SEEDS = 200;
    let proposed = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const offers = session(seed);
      expect(offers[0]?.biome).not.toBe('sea');
      proposed += offers.filter((o) => o.biome === 'sea').length;
    }
    // 0,93 à l'écriture du test.
    expect(Math.abs(proposed / SEEDS - 1)).toBeLessThanOrEqual(0.3);
  });

  it('seulement là où la voie passe assez haut pour ne jamais entrer sous l’eau', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const o of session(seed).filter((x) => x.biome === 'sea')) {
        expect(o.y).toBeGreaterThanOrEqual(SEA_ENTRY_MIN_Y);
      }
    }
  });
});
