import { describe, expect, it } from 'vitest';
import {
  isStickerId,
  pageOf,
  parseStickers,
  STICKER_PAGES,
  STICKERS,
  stickersOf,
} from '../../../src/stickers/catalog';

describe('catalogue des autocollants (addendum 0.3 §6)', () => {
  it('les 3 pages de la 0.3 inchangées : 13 animaux et amis, 9 lieux, 10 événements et ciel', () => {
    expect(STICKER_PAGES.slice(0, 3)).toEqual(['friends', 'places', 'sky']);
    expect(STICKER_PAGES.slice(0, 3).map((p) => stickersOf(p).length)).toEqual([13, 9, 10]);
  });

  it('une 4e page « voyages » réunit les autocollants des biomes rares (addendum 0.4)', () => {
    expect(STICKER_PAGES[3]).toBe('trips');
    expect(stickersOf('trips')).toEqual([
      'desert',
      'camel',
      'fennec',
      'oasis',
      'sea',
      'seaBridge',
      'harbour',
      'boat',
      'dolphin',
      'gull',
      'candy',
      'gummyBear',
      'sprinkles',
      'caramelPond',
    ]);
    expect(STICKERS).toHaveLength(46);
  });

  it('chaque autocollant une seule fois, rangé sur sa page', () => {
    expect(new Set(STICKERS).size).toBe(STICKERS.length);
    for (const page of STICKER_PAGES) {
      for (const id of stickersOf(page)) expect(pageOf(id)).toBe(page);
    }
  });

  it('l’ordre de l’addendum, page après page', () => {
    expect(STICKERS.slice(0, 3)).toEqual(['cow', 'sheep', 'chicken']);
    expect(stickersOf('places')).toEqual([
      'countryside',
      'forest',
      'mountain',
      'city',
      'station',
      'bridge',
      'viaduct',
      'tunnel',
      'crossing',
    ]);
    expect(stickersOf('sky').slice(-4)).toEqual(['night', 'rain', 'snow', 'rainbow']);
  });

  it('isStickerId : les ids du catalogue seulement', () => {
    expect(isStickerId('cowOnTrack')).toBe(true);
    expect(isStickerId('unicorn')).toBe(false);
    expect(isStickerId(3)).toBe(false);
  });
});

describe('parseStickers — `?stickers=` (debug)', () => {
  it('all = tous, dans l’ordre du catalogue', () => {
    expect(parseStickers('all')).toEqual([...STICKERS]);
  });

  it('une liste, rangée dans l’ordre du catalogue, les inconnus ignorés', () => {
    expect(parseStickers('rain, cow,nope')).toEqual(['cow', 'rain']);
    expect(parseStickers('')).toEqual([]);
  });
});
