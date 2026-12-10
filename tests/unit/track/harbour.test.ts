import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import type { Side } from '../../../src/track/Junction';
import { FEATURE_LENGTH } from '../../../src/track/PieceCatalog';
import type { Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import { TrackStreamer } from '../../../src/track/TrackStreamer';
import { RARE_BIOMES } from '../../../src/world/biomes';
import type { BiomeId } from '../../../src/world/biomeIds';

/**
 * Voie suivie d'une session (même chaîne que `TrackStreaming`) : à chaque aiguillage, l'enfant
 * prend la branche nouvelle une fois sur deux, comme dans `seaJunctions`.
 */
function drive(seed: number, start: BiomeId, junctions: number): Segment[] {
  const root = createRng(seed);
  const child = createRng(seed).fork('child');
  const path = new TrackPath();
  const followed: Segment[] = [];
  const streamer = new TrackStreamer(path, {
    generator: new TrackGenerator(root.fork('track'), { biome: start }),
    junctions: { rng: root.fork('junctions') },
    stations: { rng: root.fork('stations') },
    listener: { onBatchAdded: (b) => followed.push(...b) },
  });
  streamer.setRareBiomes(RARE_BIOMES);
  let current: BiomeId = start;
  let seen = 0;
  for (let guard = 0; seen < junctions; guard++) {
    if (guard > 20_000) throw new Error('la voie ne progresse plus');
    const pending = streamer.pendingJunction;
    if (pending) {
      const fresh: Side = pending.branches.left.biome !== current ? 'left' : 'right';
      const side: Side = child.chance(0.5) ? fresh : fresh === 'left' ? 'right' : 'left';
      current = pending.branches[side].biome;
      streamer.resolve(side);
      seen++;
    } else streamer.update(path.endS, path.endS - 20);
  }
  return followed;
}

/** Visites de la mer : suites de pièces de mer sur la voie suivie (la dernière, inachevée, ôtée). */
function seaVisits(path: readonly Segment[]): Segment[][] {
  const visits: Segment[][] = [];
  let run: Segment[] | null = null;
  for (const seg of path) {
    if (seg.biome === 'sea') {
      if (!run) visits.push((run = []));
      run.push(seg);
    } else run = null;
  }
  if (run) visits.pop();
  return visits;
}

const features = (visit: readonly Segment[]): string[] =>
  visit.flatMap((s) => (s.feature && s.feature !== 'station' ? [s.feature] : []));

describe('Le port (addendum 0.4, jalon D)', () => {
  it('un port par visite de la mer, et c’est sa première pièce spéciale (200 sessions)', () => {
    let visits = 0;
    for (let seed = 1; seed <= 200; seed++) {
      for (const visit of seaVisits(drive(seed, 'countryside', 14))) {
        visits++;
        const list = features(visit);
        expect(list[0]).toBe('harbour');
        expect(list.filter((f) => f === 'harbour')).toHaveLength(1);
      }
    }
    expect(visits).toBeGreaterThan(40);
  });

  it('une session qui part en mer commence aussi par le port', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const path = drive(seed, 'sea', 1);
      const first = path.find((s) => s.feature && s.feature !== 'station');
      expect(first?.feature).toBe('harbour');
    }
  });

  it('aucun port hors de la mer ; une pièce droite, à plat, de 48 m', () => {
    for (let seed = 1; seed <= 60; seed++) {
      for (const seg of drive(seed, 'countryside', 14)) {
        if (seg.feature !== 'harbour') continue;
        expect(seg.biome).toBe('sea');
        expect(seg.kind).toBe('line');
        expect(seg.length).toBe(FEATURE_LENGTH.harbour);
        expect(seg.y1).toBe(seg.y0);
      }
    }
    expect(FEATURE_LENGTH.harbour).toBeLessThanOrEqual(48);
  });
});
