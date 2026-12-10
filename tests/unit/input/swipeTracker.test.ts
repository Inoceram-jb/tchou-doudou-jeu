import { describe, expect, it } from 'vitest';
import { SwipeTracker, type TrackedGesture } from '../../../src/input/SwipeTracker';

function tracker() {
  const t = new SwipeTracker<string | null>();
  const out: TrackedGesture<string | null>[] = [];
  return { t, out };
}

describe('SwipeTracker — toucher ou glisser (addendum 0.8 C)', () => {
  it('un doigt posé puis levé sur place : un toucher, avec ce qu’il touchait', () => {
    const { t, out } = tracker();
    t.down(1, 100, 100, 'repeat', 80, 'loco');
    t.move(1, 104, 98, out);
    t.up(1, 105, 99, out);
    expect(out).toEqual([{ kind: 'tap', payload: 'loco' }]);
  });

  it('un doigt qui glisse d’un pas : un glissé dans le sens du doigt, pas de toucher', () => {
    const { t, out } = tracker();
    t.down(1, 300, 100, 'repeat', 80, 'loco');
    t.move(1, 250, 100, out);
    expect(out).toEqual([]);
    t.move(1, 215, 104, out);
    t.up(1, 215, 104, out);
    expect(out).toEqual([{ kind: 'swipe', dir: -1 }]);
  });

  it('repeat : un glissé par pas parcouru ; once : un seul par geste', () => {
    const many = tracker();
    many.t.down(1, 0, 0, 'repeat', 80, null);
    many.t.move(1, 170, 0, many.out);
    many.t.move(1, 250, 0, many.out);
    expect(many.out).toEqual([
      { kind: 'swipe', dir: 1 },
      { kind: 'swipe', dir: 1 },
      { kind: 'swipe', dir: 1 },
    ]);
    const once = tracker();
    once.t.down(1, 0, 0, 'once', 80, null);
    once.t.move(1, 250, 0, once.out);
    once.t.move(1, -250, 0, once.out);
    expect(once.out).toEqual([{ kind: 'swipe', dir: 1 }]);
  });

  it('revenir en arrière après un pas : un glissé dans l’autre sens', () => {
    const { t, out } = tracker();
    t.down(1, 0, 0, 'repeat', 80, null);
    t.move(1, 90, 0, out);
    t.move(1, -10, 0, out);
    expect(out).toEqual([
      { kind: 'swipe', dir: 1 },
      { kind: 'swipe', dir: -1 },
    ]);
  });

  it('sans glissé permis (none) : un doigt qui bouge trop n’est plus un toucher', () => {
    const { t, out } = tracker();
    t.down(1, 0, 0, 'none', 80, 'close');
    t.move(1, 200, 0, out);
    t.up(1, 200, 0, out);
    expect(out).toEqual([]);
  });

  it('un doigt qui monte ou descend franchement ne touche pas non plus', () => {
    const { t, out } = tracker();
    t.down(1, 0, 0, 'repeat', 80, 'x');
    t.move(1, 0, 40, out);
    t.up(1, 0, 40, out);
    expect(out).toEqual([]);
  });

  it('plusieurs doigts sont suivis à part ; un doigt annulé ou inconnu ne produit rien', () => {
    const { t, out } = tracker();
    t.down(1, 0, 0, 'repeat', 80, 'a');
    t.down(2, 500, 0, 'repeat', 80, 'b');
    t.cancel(1);
    t.up(1, 0, 0, out);
    t.up(2, 501, 0, out);
    t.up(3, 0, 0, out);
    t.move(4, 900, 0, out);
    expect(out).toEqual([{ kind: 'tap', payload: 'b' }]);
  });
});
