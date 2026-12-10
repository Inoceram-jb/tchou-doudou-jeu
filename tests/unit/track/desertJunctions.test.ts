import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import type { Junction, Side } from '../../../src/track/Junction';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import { TrackStreamer } from '../../../src/track/TrackStreamer';
import { RARE_BIOMES } from '../../../src/world/biomes';
import type { BiomeId } from '../../../src/world/biomeIds';

/**
 * Le désert aux aiguillages (addendum 0.4, jalon B), avec les vraies définitions et la vraie
 * chaîne de la voie (`TrackStreamer`, comme `TrackStreaming`) : l'enfant prend la branche
 * nouvelle une fois sur deux.
 */
function session(seed: number, rare: readonly BiomeId[], junctions = 14) {
  const root = createRng(seed);
  const child = createRng(seed).fork('child');
  const path = new TrackPath();
  const created: Junction[] = [];
  const streamer = new TrackStreamer(path, {
    generator: new TrackGenerator(root.fork('track'), { biome: 'countryside' }),
    junctions: { rng: root.fork('junctions') },
    stations: { rng: root.fork('stations') },
    listener: { onBatchAdded: () => undefined, onJunctionCreated: (j) => created.push(j) },
  });
  streamer.setRareBiomes(rare);
  let current: BiomeId = 'countryside';
  /** Biome proposé à chaque aiguillage : celui de la branche qui change de biome. */
  const proposed: BiomeId[] = [];
  for (let guard = 0; proposed.length < junctions; guard++) {
    if (guard > 10_000) throw new Error('la voie ne progresse plus');
    const pending = streamer.pendingJunction;
    if (pending) {
      // Une branche garde le biome courant, l'autre en change.
      const fresh: Side = pending.branches.left.biome !== current ? 'left' : 'right';
      const side: Side = child.chance(0.5) ? fresh : fresh === 'left' ? 'right' : 'left';
      proposed.push(pending.branches[fresh].biome);
      current = pending.branches[side].biome;
      streamer.resolve(side);
    } else streamer.update(path.endS, path.endS - 20);
  }
  return proposed;
}

describe('Le désert aux aiguillages (addendum 0.4, jalon B)', () => {
  it('le désert est le premier biome rare (bande fixe, avant la mer et Bonbons)', () => {
    expect(RARE_BIOMES).toEqual(['desert', 'sea', 'candy']);
  });

  it('proposé ≈ 2 fois en 14 aiguillages (200 sessions), jamais à l’aiguillage 0', () => {
    const SEEDS = 200;
    let proposed = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const offers = session(seed, RARE_BIOMES);
      expect(offers[0], `graine ${seed}`).not.toBe('desert');
      proposed += offers.filter((b) => b === 'desert').length;
    }
    expect(Math.abs(proposed / SEEDS - 2)).toBeLessThanOrEqual(0.5);
  });

  it('même graine, mêmes biomes rares ⇒ mêmes aiguillages ; coupé, jamais de désert', () => {
    expect(session(7, RARE_BIOMES)).toEqual(session(7, RARE_BIOMES));
    for (let seed = 1; seed <= 20; seed++) expect(session(seed, [])).not.toContain('desert');
  });
});
