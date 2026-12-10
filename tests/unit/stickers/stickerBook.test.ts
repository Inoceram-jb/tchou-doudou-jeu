import { describe, expect, it } from 'vitest';
import type { StickerId } from '../../../src/stickers/catalog';
import { StickerBook } from '../../../src/stickers/StickerBook';

function book(saved: StickerId[], forced: StickerId[] = []): StickerBook {
  return new StickerBook(() => saved, forced);
}

describe('carnet d’autocollants : gagnés pour toujours, jamais deux fois', () => {
  it('seuls les nouveaux sont gagnés, chacun une fois', () => {
    const saved: StickerId[] = ['cow'];
    expect(book(saved).newOnes(['cow', 'sheep', 'sheep', 'rain'])).toEqual(['sheep', 'rain']);
  });

  it('ceux de `?stickers=` sont possédés pour la partie : ni gagnés, ni annoncés', () => {
    const b = book([], ['rain', 'night']);
    expect(b.newOnes(['rain', 'cow'])).toEqual(['cow']);
    expect(b.has('night')).toBe(true);
  });

  it('possédés : sauvegardés et forcés, dans l’ordre du catalogue', () => {
    const b = book(['rain', 'cow'], ['countryside']);
    expect(b.list()).toEqual(['cow', 'countryside', 'rain']);
    expect(b.has('owl')).toBe(false);
  });

  it('suit la sauvegarde : un autocollant sauvegardé n’est plus nouveau', () => {
    const saved: StickerId[] = [];
    const b = new StickerBook(() => saved, []);
    expect(b.newOnes(['owl'])).toEqual(['owl']);
    saved.push('owl');
    expect(b.newOnes(['owl'])).toEqual([]);
  });
});
