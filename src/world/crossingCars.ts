import type { Rng } from '../core/Rng';
import { CROSSING_POSTS } from '../models/features';
import { BASE_COLORS, type BaseColor } from '../models/palette';
import { pointOnCourse, type Course } from './featureCourses';

/** Une voiture qui attend au passage à niveau (coordonnées absolues, cap vers la voie). */
export interface CarSpot {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly color: BaseColor;
}

/** Distance des barrières à l'axe de la voie (m). */
export const BARRIER_Z = Math.abs(CROSSING_POSTS[0]?.[1] ?? 3.1);
/** Centre de la voiture le long de la route, depuis la voie (m) : le capot à 2,6 m de la barrière. */
export const WAIT_ALONG = 7;
/** Une seconde voiture en file, derrière la première (de centre à centre, m). */
const QUEUE_GAP = 3.2;

/**
 * Les voitures qui attendent derrière les barrières (addendum 0.3 §8), logique pure : une ou
 * deux, d'un seul côté (en file) ou de part et d'autre, au milieu de la route, le nez vers la
 * voie. `rng` : le sous-flux de la pièce (même pièce, mêmes voitures).
 */
export function crossingCarSpots(road: Course, rng: Rng): CarSpot[] {
  const side = rng.chance(0.5) ? 1 : -1;
  const alongs = [side * WAIT_ALONG];
  if (rng.chance(0.5)) alongs.push(rng.chance(0.5) ? side * (WAIT_ALONG + QUEUE_GAP) : -side * WAIT_ALONG);
  const first = rng.int(0, BASE_COLORS.length - 1);
  return alongs.map((along, i) => {
    const p = pointOnCourse(road, along);
    const ahead = pointOnCourse(road, along - Math.sign(along));
    return {
      x: p.x,
      z: p.z,
      heading: Math.atan2(-(ahead.z - p.z), ahead.x - p.x),
      color: BASE_COLORS[(first + 2 * i) % BASE_COLORS.length] as BaseColor,
    };
  });
}
