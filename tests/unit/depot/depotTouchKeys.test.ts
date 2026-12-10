import { describe, expect, it } from 'vitest';
import { depotTouchOf } from '../../../src/depot/depotTouch';

describe('depotTouchOf — clés data-pick du dépôt (addendum 0.8 C)', () => {
  it('lit les cinq sortes de clés', () => {
    expect(depotTouchOf('close')).toEqual({ type: 'close' });
    expect(depotTouchOf('page:music')).toEqual({ type: 'page', page: 'music' });
    expect(depotTouchOf('tile:forest_day')).toEqual({ type: 'tile', key: 'forest_day' });
    expect(depotTouchOf('paint:violet')).toEqual({ type: 'paint', color: 'violet' });
    expect(depotTouchOf('letter:N')).toEqual({ type: 'letter', letter: 'N' });
  });

  it('une clé inconnue ne touche rien', () => {
    const letters = ['letter:', 'letter:n', 'letter:AB', 'letter:É'];
    for (const key of ['', 'page:', 'page:nope', 'tile:', 'paint:pink', 'loco:steam', 'close:1', ...letters]) {
      expect(depotTouchOf(key)).toBeNull();
    }
  });
});
