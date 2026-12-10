import { describe, expect, it } from 'vitest';
import { STICKER_PAGES, stickersOf, type StickerId } from '../../../src/stickers/catalog';
import { albumPage, PageParties, pageTurn } from '../../../src/stickers/pages';

const owning =
  (...ids: StickerId[]) =>
  (id: StickerId): boolean =>
    ids.includes(id);
const PLACES_BUT_CROSSING = stickersOf('places').filter((id) => id !== 'crossing');

describe("page de l'album", () => {
  it('toutes les cases de la page, dans l’ordre du catalogue, gagnées ou non', () => {
    const page = albumPage('friends', owning('sheep', 'farmer', 'rain'));
    expect(page.slots.map((s) => s.id)).toEqual(stickersOf('friends'));
    expect(page.slots.filter((s) => s.owned).map((s) => s.id)).toEqual(['sheep', 'farmer']);
    expect(page.complete).toBe(false);
  });

  it('complète quand tous ses autocollants sont là (les autres pages n’y font rien)', () => {
    expect(albumPage('places', owning(...stickersOf('places'))).complete).toBe(true);
    expect(albumPage('places', owning(...PLACES_BUT_CROSSING, 'rain')).complete).toBe(false);
    expect(albumPage('sky', owning(...stickersOf('places'))).complete).toBe(false);
  });
});

describe('fêtes de page', () => {
  it('le dernier autocollant d’une page la fête, une fois sa notification finie', () => {
    const parties = new PageParties();
    parties.earned(['crossing'], owning(...stickersOf('places')));
    expect(parties.shown('crossing')).toBe('places');
    expect(parties.shown('crossing')).toBeNull();
  });

  it('plusieurs gains d’un coup : la fête suit le dernier de la page', () => {
    const parties = new PageParties();
    parties.earned(['tunnel', 'cow', 'crossing'], owning(...stickersOf('places'), 'cow'));
    expect(parties.shown('tunnel')).toBeNull();
    expect(parties.shown('cow')).toBeNull();
    expect(parties.shown('crossing')).toBe('places');
  });

  it('pas de fête tant que la page n’est pas complète', () => {
    const parties = new PageParties();
    parties.earned(['bridge'], owning('bridge', 'tunnel'));
    expect(parties.shown('bridge')).toBeNull();
  });

  it('deux pages complétées en même temps : deux fêtes', () => {
    const parties = new PageParties();
    const all = owning(...stickersOf('places'), ...stickersOf('sky'));
    parties.earned(['crossing', 'rainbow'], all);
    expect([parties.shown('crossing'), parties.shown('rainbow')]).toEqual(['places', 'sky']);
  });
});

describe('sens du changement de page (album à N pages, addendum 0.4)', () => {
  const four = ['friends', 'places', 'sky', 'trips'] as const;

  it('ouverture, même page, page suivante ou précédente, en bouclant', () => {
    expect(pageTurn(four, null, 'sky')).toBe('open');
    expect(pageTurn(four, 'sky', 'sky')).toBe('same');
    expect(pageTurn(four, 'places', 'sky')).toBe('next');
    expect(pageTurn(four, 'trips', 'friends')).toBe('next');
    expect(pageTurn(four, 'friends', 'trips')).toBe('prev');
    expect(pageTurn(four, 'sky', 'places')).toBe('prev');
  });

  it('un saut par onglet tourne du côté le plus court', () => {
    expect(pageTurn(four, 'friends', 'sky')).toBe('next');
    expect(pageTurn(['a', 'b', 'c', 'd', 'e'], 'a', 'd')).toBe('prev');
  });

  it('les 4 pages du catalogue, en boucle : après « voyages » revient « amis »', () => {
    expect(STICKER_PAGES).toEqual(['friends', 'places', 'sky', 'trips']);
    expect(pageTurn(STICKER_PAGES, 'sky', 'trips')).toBe('next');
    expect(pageTurn(STICKER_PAGES, 'trips', 'friends')).toBe('next');
    expect(pageTurn(STICKER_PAGES, 'friends', 'trips')).toBe('prev');
  });
});
