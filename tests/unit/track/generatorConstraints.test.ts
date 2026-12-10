import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { MAX_OFFSET_FROM_DRIFT, TrackGenerator } from '../../../src/track/TrackGenerator';

const deg = (d: number): number => (d * Math.PI) / 180;

describe('TrackGenerator — contraintes pour les aiguillages', () => {
  it('impose une pièce donnée (courbe d’aiguillage)', () => {
    const gen = new TrackGenerator(createRng(1));
    const seg = gen.next({ force: { piece: 'SWITCH', kind: 'arc', angle: deg(22.5), radius: 30 } });
    expect(seg.kind).toBe('arc');
    expect(seg.piece).toBe('SWITCH');
    expect(seg.kind === 'arc' && seg.radius).toBe(30);
    expect(seg.end.heading).toBeCloseTo(deg(22.5), 12);
  });

  it('respecte des bornes de cap (la branche gauche ne tourne jamais à droite)', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const gen = new TrackGenerator(createRng(seed));
      for (let i = 0; i < 200; i++) {
        const seg = gen.next({ minHeading: 0 });
        expect(seg.end.heading).toBeGreaterThanOrEqual(-1e-12);
        expect(Math.abs(seg.end.heading - gen.drift)).toBeLessThanOrEqual(
          MAX_OFFSET_FROM_DRIFT + 1e-12,
        );
      }
    }
  });

  it('ramène le cap près de la dérive quand on le demande (préparation d’un aiguillage)', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const gen = new TrackGenerator(createRng(seed));
      for (let i = 0; i < 40; i++) gen.next();
      let steps = 0;
      while (Math.abs(gen.pose.heading - gen.drift) > deg(25) && steps < 20) {
        gen.next({ steerWithin: deg(25) });
        steps++;
      }
      expect(Math.abs(gen.pose.heading - gen.drift)).toBeLessThanOrEqual(deg(25) + deg(3));
      expect(steps).toBeLessThan(6);
    }
  });

  it('fork() repart de la même pose, de la même dérive et du même rang', () => {
    const gen = new TrackGenerator(createRng(9), { biome: 'forest' });
    for (let i = 0; i < 10; i++) gen.next();
    const branch = gen.fork(createRng(77), { biome: 'city' });
    expect(branch.pose).toEqual(gen.pose);
    expect(branch.drift).toBe(gen.drift);
    expect(branch.biome).toBe('city');
    expect(gen.biome).toBe('forest');
    const seg = branch.next();
    expect(seg.index).toBe(10);
    expect(seg.biome).toBe('city');
    expect(seg.start.x).toBeCloseTo(gen.pose.x, 12);
  });
});
