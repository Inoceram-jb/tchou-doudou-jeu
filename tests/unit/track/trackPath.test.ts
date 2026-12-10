import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { newPose, type Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';

function buildPath(count: number, seed = 3): { path: TrackPath; segs: Segment[] } {
  const gen = new TrackGenerator(createRng(seed));
  const path = new TrackPath();
  const segs: Segment[] = [];
  for (let i = 0; i < count; i++) {
    const seg = gen.next();
    segs.push(seg);
    path.append(seg);
  }
  return { path, segs };
}

describe('TrackPath — chemin suivi, paramétré par abscisse curviligne', () => {
  it('l’abscisse de fin est la somme des longueurs', () => {
    const { path, segs } = buildPath(20);
    expect(path.startS).toBe(0);
    expect(path.endS).toBeCloseTo(
      segs.reduce((sum, s) => sum + s.length, 0),
      9,
    );
  });

  it('échantillonne le bon segment à l’abscisse locale', () => {
    const { path, segs } = buildPath(10);
    const s = segs[0]!.length + segs[1]!.length + 1.5;
    const expected = segs[2]!.sample(1.5, newPose());
    const actual = path.sample(s, newPose());
    expect(actual.x).toBeCloseTo(expected.x, 9);
    expect(actual.z).toBeCloseTo(expected.z, 9);
    expect(actual.heading).toBeCloseTo(expected.heading, 9);
  });

  it('borne l’abscisse aux extrémités du chemin', () => {
    const { path, segs } = buildPath(5);
    const first = path.sample(-100, newPose());
    expect(first.x).toBeCloseTo(segs[0]!.start.x, 9);
    const last = path.sample(path.endS + 100, newPose());
    expect(last.x).toBeCloseTo(segs[4]!.end.x, 9);
  });

  it('donne le même résultat quel que soit l’ordre des requêtes', () => {
    const { path } = buildPath(200);
    const fresh = buildPath(200).path;
    const rng = createRng(1);
    const a = newPose();
    const b = newPose();
    for (let i = 0; i < 2000; i++) {
      const s = rng.range(0, path.endS);
      path.sample(s, a);
      fresh.sample(s, b);
      expect(a).toEqual(b);
    }
  });

  it('élague les segments entièrement derrière une abscisse et les signale', () => {
    const { path, segs } = buildPath(10);
    const removed: Segment[] = [];
    const cut = segs[0]!.length + segs[1]!.length + 0.5;
    path.trimBefore(cut, (seg) => removed.push(seg));
    expect(removed).toEqual([segs[0], segs[1]]);
    expect(path.startS).toBeCloseTo(segs[0]!.length + segs[1]!.length, 9);
    expect(path.segmentCount).toBe(8);
    const p = path.sample(cut, newPose());
    const expected = segs[2]!.sample(0.5, newPose());
    expect(p.x).toBeCloseTo(expected.x, 9);
  });

  it('refuse d’échantillonner un chemin vide', () => {
    expect(() => new TrackPath().sample(0, newPose())).toThrow();
  });
});
