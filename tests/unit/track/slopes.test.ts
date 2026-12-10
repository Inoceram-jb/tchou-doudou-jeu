import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { lineSegment, newPose, type Segment } from '../../../src/track/segments';
import { MAX_GRADE, TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import { Consist, newVehiclePose } from '../../../src/train/Consist';
import type { BiomeId } from '../../../src/world/biomeIds';

const generate = (seed: number, biome: BiomeId, n: number): Segment[] => {
  const gen = new TrackGenerator(createRng(seed), { biome });
  return Array.from({ length: n }, () => gen.next());
};

describe('Pentes douces (GDD §5.2 : PENTE_DOUCE ≤ 4 %)', () => {
  it('un segment monte linéairement de y0 à y1', () => {
    const seg = lineSegment(newPose(), 16, { piece: 'P', index: 0, y0: 1, y1: 1.5 });
    expect(seg.heightAt(0)).toBe(1);
    expect(seg.heightAt(8)).toBeCloseTo(1.25, 12);
    expect(seg.heightAt(16)).toBe(1.5);
    expect(lineSegment(newPose(), 8).heightAt(4)).toBe(0);
  });

  it('la pente ne dépasse jamais 4 % et les hauteurs se raccordent', () => {
    for (const biome of ['countryside', 'forest', 'mountain'] as const) {
      for (let seed = 1; seed <= 20; seed++) {
        const segs = generate(seed, biome, 400);
        segs.forEach((s, i) => {
          expect(Math.abs(s.y1 - s.y0) / s.length).toBeLessThanOrEqual(MAX_GRADE + 1e-12);
          if (i > 0) expect(s.y0).toBe(segs[i - 1]!.y1);
        });
      }
    }
  });

  it('la ville reste plate ; la montagne monte et descend', () => {
    expect(generate(3, 'city', 300).every((s) => s.y0 === 0 && s.y1 === 0)).toBe(true);
    const mountain = generate(3, 'mountain', 300);
    expect(Math.max(...mountain.map((s) => Math.abs(s.y1)))).toBeGreaterThan(2.5);
    expect(Math.max(...mountain.map((s) => Math.abs(s.y1)))).toBeLessThanOrEqual(8.5);
  });

  it('une bifurcation repart de la même hauteur', () => {
    const gen = new TrackGenerator(createRng(5), { biome: 'mountain' });
    for (let i = 0; i < 30; i++) gen.next();
    const y = gen.elevation;
    expect(gen.fork(createRng(6)).next().y0).toBe(y);
  });

  it('le chemin donne la hauteur à toute abscisse', () => {
    const path = new TrackPath();
    for (const s of generate(9, 'mountain', 50)) path.append(s);
    const seg = path.segments[20]!;
    const s = path.startOf(20) + seg.length / 3;
    expect(path.heightAt(s)).toBeCloseTo(seg.heightAt(seg.length / 3), 12);
  });

  it('chaque véhicule se pose à la hauteur de ses essieux et s’incline dans la pente', () => {
    const path = new TrackPath();
    path.append(lineSegment(newPose(), 16, { piece: 'P', index: 0, y0: 0, y1: 0 }));
    path.append(
      lineSegment({ x: 16, z: 0, heading: 0 }, 16, {
        piece: 'P',
        index: 1,
        y0: 0,
        y1: 0.6,
        startS: 16,
      }),
    );
    path.append(
      lineSegment({ x: 32, z: 0, heading: 0 }, 16, {
        piece: 'P',
        index: 2,
        y0: 0.6,
        y1: 1.2,
        startS: 32,
      }),
    );
    const consist = new Consist([{ length: 4.4, bogieInset: 0.8 }], 0.6);
    const pose = newVehiclePose();
    consist.computePoses(path, 30, [pose]);
    expect(pose.pitch).toBeCloseTo(Math.atan(0.6 / 16), 6);
    expect(pose.y).toBeCloseTo(path.heightAt(30 - 2.2), 6);
  });
});
