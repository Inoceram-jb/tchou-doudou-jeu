import { describe, expect, it } from 'vitest';
import { placeRecomposedFront } from '../../../src/train/Train';

describe('Train recomposé au dépôt : il reste sur la voie connue', () => {
  it('garde sa place quand le nouveau convoi tient dans l’historique', () => {
    expect(placeRecomposedFront(500, 40, 200, 900)).toBe(500);
  });
  it('avance juste assez quand la queue sortirait de l’historique', () => {
    expect(placeRecomposedFront(30, 45, 0, 400)).toBe(46);
  });
  it('ne dépasse jamais la fin de la voie générée', () => {
    expect(placeRecomposedFront(1000, 45, 0, 400)).toBe(400);
  });
});
