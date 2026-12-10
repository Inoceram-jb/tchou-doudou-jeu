import { describe, expect, it } from 'vitest';
import { spotAhead } from '../../../src/edu/spotAhead';
import { lineSegment, newPose, type TrackFeature } from '../../../src/track/segments';
import { TrackPath } from '../../../src/track/TrackPath';

/** Chemin droit fait de morceaux [longueur, pièce spéciale éventuelle]. */
function path(parts: readonly (readonly [number, TrackFeature?])[]): TrackPath {
  const p = new TrackPath();
  const start = newPose();
  parts.forEach(([length, feature], index) => {
    p.append(lineSegment(start, length, { piece: 'T', index, ...(feature ? { feature } : {}) }));
    start.x += length;
  });
  return p;
}

describe('spotAhead (place libre devant le train pour un moment d’éveil)', () => {
  it('à `ahead` m devant quand la voie est libre', () => {
    expect(spotAhead(path([[400]]), 10, 140, 70)).toBe(150);
  });

  it('saute une pièce spéciale (et 12 m après elle)', () => {
    const p = path([[100], [40, 'bridge'], [260]]);
    expect(spotAhead(p, 0, 110, 50)).toBe(152);
  });

  it('saute aussi une pièce qui chevauche l’étendue demandée', () => {
    const p = path([[150], [60, 'station'], [300]]);
    // [130, 130 + 30] (± 10 m) touche la gare : on reprend 12 m après elle.
    expect(spotAhead(p, 0, 130, 50, 30)).toBe(222);
  });

  it('null si la voie connue est trop courte', () => {
    expect(spotAhead(path([[100]]), 0, 140, 80)).toBeNull();
  });
});
