import { describe, expect, it } from 'vitest';
import { ShelfHand } from '../../../src/depot/ShelfHand';
import { HAND_MS } from '../../../src/input/NotchLever';

describe('ShelfHand — la main 👆 de l’étagère (addendum 0.8 C)', () => {
  it('se montre au premier passage à l’étagère, se retire au premier wagon accroché', () => {
    const hand = new ShelfHand();
    expect(hand.update(false, false, 0)).toBe(false);
    expect(hand.update(true, false, 1000)).toBe(true);
    expect(hand.update(true, true, 2000)).toBe(false);
  });

  it('une fois par lancement : après HAND_MS, elle ne revient plus, même à un autre passage', () => {
    const hand = new ShelfHand();
    expect(hand.update(true, false, 0)).toBe(true);
    expect(hand.update(false, false, 1000)).toBe(false);
    expect(hand.update(true, false, HAND_MS - 1)).toBe(true);
    expect(hand.update(true, false, HAND_MS)).toBe(false);
    expect(hand.update(true, false, HAND_MS * 3)).toBe(false);
  });
});
