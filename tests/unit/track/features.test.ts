import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { FEATURE_LENGTH, FEATURE_SPACING } from '../../../src/track/PieceCatalog';
import type { Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { BIOME_DEFS, type FeatureKind } from '../../../src/world/biomes';
import { BIOMES, type BiomeId } from '../../../src/world/biomeIds';

const run = (seed: number, biome: BiomeId, count: number, feature = true): Segment[] => {
  const gen = new TrackGenerator(createRng(seed), { biome });
  return Array.from({ length: count }, () => gen.next({ feature }));
};

describe('Pièces spéciales (GDD §5.2 : pont, viaduc, tunnel, passage à niveau)', () => {
  it('chaque biome reçoit ses pièces à lui, droites, à plat, de la bonne longueur', () => {
    for (const biome of BIOMES) {
      const { features, featureRules } = BIOME_DEFS[biome];
      // Plus la pièce d'ouverture de chaque visite (le port de la mer, addendum 0.4 jalon D).
      const opening = featureRules?.opening;
      const allowed = [...features.map((f) => f.kind), ...(opening ? [opening] : [])];
      const specials = run(7, biome, 600).filter((s) => s.feature);
      expect(specials.length).toBeGreaterThan(5);
      for (const s of specials) {
        expect(allowed).toContain(s.feature);
        expect(s.kind).toBe('line');
        expect(s.length).toBe(FEATURE_LENGTH[s.feature as FeatureKind]);
        expect(s.y1).toBe(s.y0);
        expect(s.end.heading).toBe(s.start.heading);
      }
    }
  });

  it('espacées comme prévu le long de la voie', () => {
    for (const seed of [1, 2, 3, 99]) {
      const specials = run(seed, 'countryside', 800).filter((s) => s.feature);
      for (let i = 1; i < specials.length; i++) {
        const gap = specials[i]!.startS - (specials[i - 1]!.startS + specials[i - 1]!.length);
        expect(gap).toBeGreaterThanOrEqual(FEATURE_SPACING[0]);
        // Une pièce de voie de plus au plus (16 m) avant que l'espacement soit atteint.
        expect(gap).toBeLessThanOrEqual(FEATURE_SPACING[1] + 16);
      }
    }
  });

  it('jamais sans autorisation (préparation d’aiguillage, branches prévisualisées)', () => {
    expect(run(7, 'mountain', 600, false).some((s) => s.feature)).toBe(false);
  });

  it('déterministe, et sans changer le tirage de la voie ordinaire', () => {
    const a = run(42, 'forest', 300).map((s) => `${s.piece}:${s.end.x.toFixed(6)}`);
    const b = run(42, 'forest', 300).map((s) => `${s.piece}:${s.end.x.toFixed(6)}`);
    expect(a).toEqual(b);
  });
});

describe('Pièces spéciales dans le flux de voie', () => {
  it('sur la voie suivie, jamais dans les 60 m qui préparent un aiguillage ni dans une branche', async () => {
    const { TrackPath } = await import('../../../src/track/TrackPath');
    const { TrackStreamer } = await import('../../../src/track/TrackStreamer');
    for (const seed of [3, 11, 2024]) {
      const path = new TrackPath();
      const seen: Segment[] = [];
      const pointes: number[] = [];
      const branchSegs: Segment[] = [];
      const streamer = new TrackStreamer(path, {
        generator: new TrackGenerator(createRng(seed).fork('track'), { biome: 'countryside' }),
        junctions: { rng: createRng(seed).fork('junctions') },
        listener: {
          onBatchAdded: (b) => seen.push(...b),
          onJunctionCreated: (j) => {
            pointes.push(j.s);
            branchSegs.push(...j.branches.left.segments, ...j.branches.right.segments);
          },
        },
      });
      let front = 30;
      while (front < 6000) {
        front = Math.min(front + 7, path.endS);
        streamer.update(front, front - 20);
        const j = streamer.pendingJunction;
        if (j && front >= j.s - 5) streamer.resolve(j.id % 2 ? 'left' : 'right');
      }
      const specials = seen.filter((s) => s.feature);
      expect(specials.length).toBeGreaterThan(10);
      for (const s of specials) {
        for (const p of pointes) {
          const end = s.startS + s.length;
          expect(end <= p - 60 || s.startS >= p).toBe(true);
        }
      }
      // Les branches prévisualisées n'en ont pas (la branche abandonnée disparaît en fondu).
      expect(branchSegs.some((s) => s.feature)).toBe(false);
    }
  });
});
