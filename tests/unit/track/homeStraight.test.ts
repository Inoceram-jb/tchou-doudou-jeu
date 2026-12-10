import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { newPose, type Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import { TrackStreamer } from '../../../src/track/TrackStreamer';
import {
  HOME_AHEAD,
  HOME_STRAIGHT,
  SHED_FOOTPRINT_HALF_WIDTH,
  shedSpan,
} from '../../../src/world/homeLayout';

/** Une partie jusqu'à `front`, aiguillages pris au fil de l'eau, puis la fin de session. */
function playUntil(seed: number, front: number) {
  const rng = createRng(seed);
  const path = new TrackPath();
  const live: Segment[][] = [];
  const branches: Segment[] = [];
  let discarded = 0;
  const forget = (segments: readonly Segment[]): void => {
    const gone = new Set(segments);
    for (let i = branches.length - 1; i >= 0; i--) {
      if (gone.has(branches[i] as Segment)) branches.splice(i, 1);
    }
  };
  const streamer = new TrackStreamer(path, {
    generator: new TrackGenerator(rng.fork('track')),
    junctions: { rng: rng.fork('junctions') },
    stations: { rng: rng.fork('stations') },
    listener: {
      onBatchAdded: (b) => live.push([...b]),
      onBatchRemoved: (b) => {
        const i = live.findIndex((l) => l[0] === b[0]);
        expect(i).toBeGreaterThanOrEqual(0);
        live.splice(i, 1);
      },
      onBatchCut: (old, kept) => {
        const i = live.findIndex((l) => l[0] === old[0]);
        expect(i).toBeGreaterThanOrEqual(0);
        live[i] = [...kept];
      },
      onJunctionCreated: (j) =>
        branches.push(...j.branches.left.segments, ...j.branches.right.segments),
      // La branche choisie entre dans le chemin : seule l'autre reste à part.
      onJunctionResolved: (j, side) => forget(j.branches[side].segments),
      onJunctionDiscarded: (j) => {
        discarded++;
        // Ses deux branches quittent le monde avec lui.
        forget([...j.branches.left.segments, ...j.branches.right.segments]);
      },
    },
  });
  for (let f = 30; f <= front; f += 5) {
    streamer.update(f, f - 20);
    const pending = streamer.pendingJunction;
    if (pending && pending.s - f < 30) streamer.resolve(seed % 2 ? 'left' : 'right');
  }
  const hadPending = streamer.pendingJunction !== null;
  const homeS = streamer.terminate(front + HOME_AHEAD, HOME_STRAIGHT, rng.fork('home'));
  return { path, streamer, live, branches, homeS, hadPending, discarded: () => discarded };
}

describe('fin de session : la voie finit par une droite, dans la remise (addendum 0.1.1, B5)', () => {
  it('sur 500 seeds, aucune voie dans l’emprise de la remise hors de sa droite d’entrée', () => {
    const p = newPose();
    for (let seed = 1; seed <= 500; seed++) {
      const front = 60 + ((seed * 37) % 2400);
      const { path, branches, homeS } = playUntil(seed, front);
      const last = path.segments.at(-1) as Segment;
      // La droite : assez loin devant, assez longue, et la voie finit avec elle.
      expect(last.kind).toBe('line');
      expect(last.length).toBeCloseTo(HOME_STRAIGHT, 9);
      expect(homeS).toBeGreaterThanOrEqual(front + HOME_AHEAD);
      expect(path.endS).toBeCloseTo(homeS + HOME_STRAIGHT, 9);
      expect(last.y1).toBe(last.y0);
      // Boîte orientée de la remise, alignée sur la tangente de la droite.
      const cos = Math.cos(last.start.heading);
      const sin = Math.sin(last.start.heading);
      const [u0, u1] = shedSpan();
      const inside = (x: number, z: number): boolean => {
        const dx = x - last.start.x;
        const dz = z - last.start.z;
        const u = dx * cos - dz * sin;
        const v = -dx * sin - dz * cos;
        return u >= u0 && u <= u1 && Math.abs(v) <= SHED_FOOTPRINT_HALF_WIDTH;
      };
      for (const seg of [...path.segments.slice(0, -1), ...branches]) {
        for (let u = 0; u <= seg.length; u += 1) {
          seg.sample(u, p);
          if (inside(p.x, p.z))
            throw new Error(`seed ${seed} : voie dans la remise (${seg.piece})`);
        }
      }
    }
  });

  it('la voie ne s’étend plus après la remise, et les lots suivent le chemin', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const front = 80 + seed * 29;
      const { path, streamer, live } = playUntil(seed, front);
      const end = path.endS;
      streamer.update(end - 2, end - 22);
      expect(path.endS).toBe(end);
      expect(streamer.pendingJunction).toBeNull();
      const kept = live.flat();
      const from = path.segments.indexOf(kept[0] as Segment);
      expect(from).toBeGreaterThanOrEqual(0);
      expect(kept).toEqual(path.segments.slice(from));
      // Le chemin reste raccordé jusqu'au bout.
      for (let i = 1; i < path.segments.length; i++) {
        const a = path.segments[i - 1] as Segment;
        const b = path.segments[i] as Segment;
        expect(Math.hypot(a.end.x - b.start.x, a.end.z - b.start.z)).toBeLessThan(1e-6);
        expect(b.start.heading).toBeCloseTo(a.end.heading, 9);
        expect(b.y0).toBeCloseTo(a.y1, 9);
      }
    }
  });

  it('un aiguillage en attente disparaît (la voie ne se divise plus)', () => {
    let seen = 0;
    for (let seed = 1; seed <= 200 && seen < 5; seed++) {
      const game = playUntil(seed, 200 + seed * 11);
      if (!game.hadPending) continue;
      seen++;
      expect(game.discarded()).toBe(1);
      expect(game.streamer.pendingJunction).toBeNull();
    }
    expect(seen).toBe(5);
  });

  it('nouvelle session : la voie repart du bout de la remise, tout droit d’abord', () => {
    const { path, streamer, homeS } = playUntil(7, 500);
    const count = path.segmentCount;
    streamer.resume();
    streamer.update(homeS, homeS - 20);
    expect(path.segmentCount).toBeGreaterThan(count);
    // Jusqu'au prochain aiguillage au moins (pas avant 250 m).
    expect(path.endS).toBeGreaterThanOrEqual(homeS + 250);
    const home = path.segments[count - 1] as Segment;
    const next = path.segments[count] as Segment;
    expect(next.start.heading).toBeCloseTo(home.end.heading, 9);
    expect(next.index).toBe(home.index + 1);
    for (let i = 1; i < path.segments.length; i++) {
      expect((path.segments[i] as Segment).end.x).toBeGreaterThan(
        (path.segments[i - 1] as Segment).end.x,
      );
    }
  });
});
