import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import type { Junction, Side } from '../../../src/track/Junction';
import { newPose, type Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import {
  AHEAD_METERS,
  BRANCH_PREVIEW_METERS,
  JUNCTION_SPACING,
  TrackStreamer,
} from '../../../src/track/TrackStreamer';

function makeStreamer(seed: number) {
  const path = new TrackPath();
  const created: Junction[] = [];
  const resolved: [Junction, Side][] = [];
  const streamer = new TrackStreamer(path, {
    generator: new TrackGenerator(createRng(seed).fork('track'), { biome: 'countryside' }),
    junctions: { rng: createRng(seed).fork('junctions') },
    listener: {
      onJunctionCreated: (j) => created.push(j),
      onJunctionResolved: (j, side) => resolved.push([j, side]),
    },
  });
  return { streamer, path, created, resolved };
}

/** Roule jusqu'à ce qu'un aiguillage soit en attente ; renvoie l'abscisse atteinte. */
function driveToJunction(streamer: TrackStreamer, path: TrackPath, from = 30): number {
  let front = from;
  while (!streamer.pendingJunction) {
    front += 5;
    streamer.update(front, front - 20);
    if (front > 100_000) throw new Error('aucun aiguillage');
  }
  return Math.min(front, path.endS);
}

/** Pilote : roule et choisit `choose(id)` à chaque aiguillage. */
function run(seed: number, distance: number, choose: (id: number) => Side): Segment[] {
  const { streamer, path } = makeStreamer(seed);
  const segs: Segment[] = [];
  let front = 30;
  for (let guard = 0; front < distance; guard++) {
    if (guard > 100_000) throw new Error('la voie ne progresse plus');
    front = Math.min(front + 7, path.endS);
    streamer.update(front, front - 20);
    const j = streamer.pendingJunction;
    if (j && front >= j.s - 5) streamer.resolve(choose(j.id));
  }
  for (const seg of path.segments) segs.push(seg);
  return segs;
}

const describeSeg = (s: Segment) => `${s.piece}|${s.end.x.toFixed(5)}|${s.end.z.toFixed(5)}`;

function polyline(segments: readonly Segment[], step = 2): { x: number; z: number }[] {
  const pts: { x: number; z: number }[] = [];
  const p = newPose();
  for (const seg of segments) {
    for (let s = 0; s <= seg.length; s += step) {
      seg.sample(s, p);
      pts.push({ x: p.x, z: p.z });
    }
  }
  return pts;
}

describe('TrackStreamer — aiguillages (GDD §5.4)', () => {
  it('place un aiguillage dans les premières centaines de mètres et arrête la voie à la pointe', () => {
    const { streamer, path, created } = makeStreamer(1);
    driveToJunction(streamer, path);
    const j = streamer.pendingJunction!;
    expect(created).toEqual([j]);
    expect(j.s).toBeGreaterThan(200);
    expect(j.s).toBeLessThan(500);
    expect(path.endS).toBeCloseTo(j.s, 9);
    // Tant que le choix n'est pas fait, la voie ne va pas plus loin.
    streamer.update(j.s - 1, j.s - 20);
    expect(path.endS).toBeCloseTo(j.s, 9);
  });

  it('prévisualise deux branches de 300 m, aux couleurs différentes, vers deux biomes différents', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { streamer, path } = makeStreamer(seed);
      driveToJunction(streamer, path);
      const j = streamer.pendingJunction!;
      const { left, right } = j.branches;
      expect(left.color).not.toBe(right.color);
      expect(left.biome).not.toBe(right.biome);
      expect([left.biome, right.biome]).toContain('countryside');
      for (const b of [left, right]) {
        const len = b.segments.reduce((sum, s) => sum + s.length, 0);
        expect(len).toBeGreaterThanOrEqual(BRANCH_PREVIEW_METERS);
        expect(b.segments[0]!.start.x).toBeCloseTo(j.pose.x, 9);
        expect(b.segments.every((s) => s.biome === b.biome)).toBe(true);
      }
      expect(left.segments[0]!.kind === 'arc' && left.segments[0]!.angle).toBeGreaterThan(0);
      expect(right.segments[0]!.kind === 'arc' && right.segments[0]!.angle).toBeLessThan(0);
    }
  });

  it('les deux couleurs sont bien contrastées (jamais voisines sur le cercle chromatique)', () => {
    const wheel = ['tomato', 'orange', 'sun', 'apple', 'sky', 'violet'];
    for (let seed = 1; seed <= 60; seed++) {
      const { streamer, path } = makeStreamer(seed);
      driveToJunction(streamer, path);
      const j = streamer.pendingJunction!;
      const a = wheel.indexOf(j.branches.left.color);
      const b = wheel.indexOf(j.branches.right.color);
      const distance = Math.min(Math.abs(a - b), 6 - Math.abs(a - b));
      expect(distance).toBeGreaterThanOrEqual(2);
    }
  });

  it('les deux branches s’écartent sans jamais se croiser ni se toucher (≥ 4 m)', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const { streamer, path } = makeStreamer(seed);
      driveToJunction(streamer, path);
      const j = streamer.pendingJunction!;
      const left = polyline(j.branches.left.segments);
      const right = polyline(j.branches.right.segments);
      let min = Infinity;
      for (const a of left) {
        if (Math.hypot(a.x - j.pose.x, a.z - j.pose.z) < 12) continue;
        for (const b of right) min = Math.min(min, Math.hypot(a.x - b.x, a.z - b.z));
      }
      expect(min).toBeGreaterThanOrEqual(4);
    }
  });

  it('le choix ajoute exactement la branche prévisualisée, puis la génération reprend', () => {
    const { streamer, path, resolved } = makeStreamer(5);
    const front = driveToJunction(streamer, path);
    const j = streamer.pendingJunction!;
    const preview = j.branches.right.segments.map(describeSeg);
    const before = path.segmentCount;
    streamer.resolve('right');
    expect(resolved).toEqual([[j, 'right']]);
    expect(streamer.pendingJunction).toBeNull();
    expect(path.segments.slice(before, before + preview.length).map(describeSeg)).toEqual(preview);
    streamer.update(front + 10, front - 10);
    expect(path.endS).toBeGreaterThanOrEqual(front + 10 + AHEAD_METERS);
  });

  it('même seed + mêmes choix ⇒ même voie ; autre choix ⇒ autre voie', () => {
    const alternate = (id: number): Side => (id % 2 === 0 ? 'left' : 'right');
    const a = run(11, 4000, alternate).map(describeSeg);
    const b = run(11, 4000, alternate).map(describeSeg);
    const c = run(11, 4000, () => 'left').map(describeSeg);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('espace les aiguillages de 360 à 720 m (45 à 90 s à vitesse moyenne)', () => {
    const { streamer, path } = makeStreamer(21);
    const positions: number[] = [];
    let front = 30;
    for (let guard = 0; positions.length < 8; guard++) {
      if (guard > 100_000) throw new Error('pas assez d’aiguillages');
      front = Math.min(front + 7, path.endS);
      streamer.update(front, front - 20);
      const j = streamer.pendingJunction;
      if (j && front >= j.s - 5) {
        positions.push(j.s);
        streamer.resolve('left');
      }
    }
    for (let i = 1; i < positions.length; i++) {
      const gap = positions[i]! - positions[i - 1]!;
      expect(gap).toBeGreaterThanOrEqual(JUNCTION_SPACING[0] - 1e-6);
      expect(gap).toBeLessThanOrEqual(JUNCTION_SPACING[1] + 120);
    }
  });

  it('la voie choisie ne se recroise jamais, aiguillage après aiguillage', () => {
    for (const seed of [3, 4, 5]) {
      const segs = run(seed, 8000, (id) => (id % 3 === 0 ? 'right' : 'left'));
      for (const s of segs) expect(Math.abs(s.end.heading)).toBeLessThan(Math.PI / 2);
      for (let i = 1; i < segs.length; i++) {
        expect(segs[i]!.start.x).toBeCloseTo(segs[i - 1]!.end.x, 9);
      }
    }
  });
});
