import type { TrackPath } from '../track/TrackPath';

/**
 * Abscisse libre à ~`ahead` m devant `front` : sur `span` m (et 10 m autour), ni pièce spéciale
 * (tunnel, gare, pont, viaduc, passage à niveau). `null` si la voie connue est trop courte
 * (moins de `min` m devant, ou plus assez de voie après, à `margin` m de son bout).
 */
export function spotAhead(
  path: TrackPath,
  front: number,
  ahead: number,
  min: number,
  span = 0,
  margin = 30,
): number | null {
  let s = Math.min(front + ahead, path.endS - margin - span);
  for (let guard = 0; guard < 8; guard++) {
    const end = featureEnd(path, s - 10, s + span + 10);
    if (end === null) break;
    s = end + 12;
  }
  if (s - front < min || s + span > path.endS - margin / 2) return null;
  return s;
}

/** Fin de la première pièce spéciale du chemin qui chevauche [a, b], sinon `null`. */
function featureEnd(path: TrackPath, a: number, b: number): number | null {
  for (let i = path.indexAt(a); i < path.segmentCount; i++) {
    const start = path.startOf(i);
    if (start > b) break;
    const seg = path.segments[i];
    if (seg?.feature) return start + seg.length;
  }
  return null;
}
