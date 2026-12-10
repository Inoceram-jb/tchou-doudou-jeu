import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import type { Junction } from '../../../src/track/Junction';
import { STATION_LENGTH } from '../../../src/track/PieceCatalog';
import type { Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import { FIRST_STATION, STATION_SPACING, TrackStreamer } from '../../../src/track/TrackStreamer';

/** Roule `distance` mètres en choisissant tour à tour gauche et droite ; garde toute la voie. */
function drive(seed: number, distance: number) {
  const path = new TrackPath();
  const junctions: Junction[] = [];
  const segments: Segment[] = [];
  const streamer = new TrackStreamer(path, {
    generator: new TrackGenerator(createRng(seed).fork('track'), { biome: 'countryside' }),
    junctions: { rng: createRng(seed).fork('junctions') },
    stations: { rng: createRng(seed).fork('stations') },
    listener: {
      onJunctionCreated: (j) => junctions.push(j),
      onBatchAdded: (batch) => segments.push(...batch),
    },
  });
  let front = 30;
  for (let guard = 0; front < distance; guard++) {
    if (guard > 200_000) throw new Error('la voie ne progresse plus');
    front = Math.min(front + 7, path.endS);
    streamer.update(front, front - 20);
    const j = streamer.pendingJunction;
    if (j && front >= j.s - 5) streamer.resolve(j.id % 2 ? 'left' : 'right');
  }
  return { segments, junctions, stations: segments.filter((s) => s.feature === 'station') };
}

describe('Gares sur la voie (GDD §5.8 : une toutes les 2 à 3 min)', () => {
  for (const seed of [1, 7, 42, 2024]) {
    it(`seed ${seed} : une droite à plat de ${STATION_LENGTH} m, régulièrement`, () => {
      const { stations, junctions } = drive(seed, 20_000);
      expect(stations.length).toBeGreaterThanOrEqual(12);
      for (const st of stations) {
        expect(st.kind).toBe('line');
        expect(st.length).toBe(STATION_LENGTH);
        expect(st.y1).toBe(st.y0);
      }
      // La première arrive vite (dans la première minute et demie au lièvre).
      const first = stations[0] as Segment;
      expect(first.startS).toBeGreaterThanOrEqual(FIRST_STATION[0]);
      expect(first.startS).toBeLessThan(FIRST_STATION[1] + 500);
      // Ensuite, 1 000 à 1 500 m entre deux gares (un peu plus si un aiguillage gênait).
      for (let i = 1; i < stations.length; i++) {
        const gap = (stations[i] as Segment).startS - (stations[i - 1] as Segment).startS;
        expect(gap).toBeGreaterThanOrEqual(STATION_SPACING[0] + STATION_LENGTH);
        expect(gap).toBeLessThan(STATION_SPACING[1] + STATION_LENGTH + 800);
      }
      // Jamais près d'un aiguillage : le quai et l'arrêt restent au calme.
      for (const st of stations) {
        for (const j of junctions) {
          const after = j.s - (st.startS + st.length);
          const before = st.startS - j.s;
          expect(after < 0 ? before : after, `aiguillage ${j.id}`).toBeGreaterThanOrEqual(80);
        }
      }
    });
  }

  it('même seed et mêmes choix ⇒ mêmes gares', () => {
    const a = drive(9, 8000).stations.map((s) => s.startS);
    const b = drive(9, 8000).stations.map((s) => s.startS);
    expect(a).toEqual(b);
  });

  it('sans l’option `stations`, pas de gare (les tests de voie restent inchangés)', () => {
    const path = new TrackPath();
    const streamer = new TrackStreamer(path, {
      generator: new TrackGenerator(createRng(3).fork('track'), { biome: 'city' }),
    });
    streamer.update(3000, 0);
    expect(path.segments.some((s) => s.feature === 'station')).toBe(false);
  });
});
