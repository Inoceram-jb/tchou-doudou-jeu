import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import type { Segment } from '../../../src/track/segments';
import { AHEAD_METERS, HISTORY_METERS, TrackStreamer } from '../../../src/track/TrackStreamer';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';

function makeStreamer() {
  const added: Segment[][] = [];
  const removed: Segment[][] = [];
  const path = new TrackPath();
  const streamer = new TrackStreamer(path, {
    generator: new TrackGenerator(createRng(4)),
    listener: {
      onBatchAdded: (b) => added.push([...b]),
      onBatchRemoved: (b) => removed.push([...b]),
    },
  });
  return { streamer, path, added, removed };
}

describe('TrackStreamer sans aiguillage — génération devant, historique derrière (GDD §5.3)', () => {
  it('génère au moins 400 m devant le train', () => {
    const { streamer, path } = makeStreamer();
    streamer.update(30, 10);
    expect(path.endS).toBeGreaterThanOrEqual(30 + AHEAD_METERS);
  });

  it('ajoute la voie par lots, et chaque lot est contigu', () => {
    const { streamer, added } = makeStreamer();
    streamer.update(30, 10);
    expect(added.length).toBeGreaterThan(1);
    const flat = added.flat();
    flat.forEach((seg, i) => expect(seg.index).toBe(i));
  });

  it('conserve au moins 300 m d’historique derrière la queue, et recycle le reste', () => {
    const { streamer, path, removed } = makeStreamer();
    for (let front = 30; front < 5000; front += 5) {
      streamer.update(front, front - 20);
      if (front - 20 > HISTORY_METERS + 200) {
        expect(path.startS).toBeLessThanOrEqual(front - 20 - HISTORY_METERS);
      }
    }
    expect(removed.length).toBeGreaterThan(0);
  });

  it('la mémoire reste bornée sur un long trajet (pas de fuite de segments)', () => {
    const { streamer, path, added, removed } = makeStreamer();
    let maxSegments = 0;
    for (let front = 30; front < 60_000; front += 13) {
      streamer.update(front, front - 20);
      maxSegments = Math.max(maxSegments, path.segmentCount);
    }
    expect(maxSegments).toBeLessThan(150);
    const live = added.flat().length - removed.flat().length;
    expect(live).toBe(path.segmentCount);
  });

  it('en marche arrière, ne retire rien', () => {
    const { streamer, path } = makeStreamer();
    streamer.update(2000, 1980);
    const start = path.startS;
    for (let front = 2000; front > 1700; front -= 5) streamer.update(front, front - 20);
    expect(path.startS).toBe(start);
  });
});
