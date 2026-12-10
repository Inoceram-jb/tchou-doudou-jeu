import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { BARRIER_Z, crossingCarSpots } from '../../../src/world/crossingCars';
import { courseDistance } from '../../../src/world/featureCourses';
import { crossingTrack } from './crossingTrack';

/** Voie droite (cap 0,3 rad) avec un passage à niveau au milieu ; sa route. */
const road = () => crossingTrack(0, 1, 0.3);

describe('Voitures qui attendent au passage à niveau (addendum 0.3 §8)', () => {
  it('une ou deux voitures, toujours les mêmes pour la même pièce', () => {
    const { road: r } = road();
    const counts = new Set<number>();
    for (let seed = 0; seed < 40; seed++) {
      const spots = crossingCarSpots(r, createRng(seed));
      counts.add(spots.length);
      expect(crossingCarSpots(r, createRng(seed))).toEqual(spots);
    }
    expect([...counts].sort()).toEqual([1, 2]);
  });

  it('sur la route, derrière les barrières, le nez vers la voie, sans se toucher', () => {
    const { road: r, mid } = road();
    for (let seed = 0; seed < 40; seed++) {
      const spots = crossingCarSpots(r, createRng(seed));
      for (const car of spots) {
        expect(courseDistance(r, car.x, car.z)).toBeLessThan(0.05);
        // Le capot (1,3 m devant le centre) reste derrière la barrière.
        expect(Math.hypot(car.x - mid.x, car.z - mid.z) - 1.3).toBeGreaterThan(BARRIER_Z + 1);
        const dx = Math.cos(car.heading);
        const dz = -Math.sin(car.heading);
        const ahead = Math.hypot(car.x + dx - mid.x, car.z + dz - mid.z);
        expect(ahead).toBeLessThan(Math.hypot(car.x - mid.x, car.z - mid.z) - 0.9);
      }
      const [a, b] = spots;
      if (a && b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(3);
    }
  });
});
