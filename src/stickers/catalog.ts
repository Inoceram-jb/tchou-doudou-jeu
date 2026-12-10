/**
 * Autocollants (addendum 0.3 §6) : 32 en 3 pages, puis une page « voyages » (addendum 0.4),
 * gagnés à la première rencontre et gardés pour toujours. Les ids sont sauvegardés : ne jamais
 * en renommer un.
 */
export const STICKER_PAGES = ['friends', 'places', 'sky', 'trips'] as const;
export type StickerPage = (typeof STICKER_PAGES)[number];
/** L'album du dépôt : ses pages d'autocollants, puis le juke-box (addendum 0.6 §5 quinquies). */
export const ALBUM_PAGES = [...STICKER_PAGES, 'music'] as const;
export type AlbumPageId = (typeof ALBUM_PAGES)[number];

const PAGES = {
  /** Animaux et amis : les 13 espèces qui répondent au sifflet. */
  friends: [
    'cow',
    'sheep',
    'chicken',
    'bird',
    'dog',
    'deer',
    'rabbit',
    'marmot',
    'goat',
    'owl',
    'pedestrian',
    'child',
    'farmer',
  ],
  /** Lieux : les biomes, la gare, les pièces de voie remarquables. */
  places: [
    'countryside',
    'forest',
    'mountain',
    'city',
    'station',
    'bridge',
    'viaduct',
    'tunnel',
    'crossing',
  ],
  /** Événements et ciel. */
  sky: [
    'balloon',
    'plane',
    'herd',
    'convoy',
    'cowOnTrack',
    'shootingStar',
    'night',
    'rain',
    'snow',
    'rainbow',
  ],
  /** Voyages (addendum 0.4) : les biomes rares, leurs habitants et leurs lieux. */
  trips: [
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
  ],
} as const satisfies Record<StickerPage, readonly string[]>;

export type StickerId = (typeof PAGES)[StickerPage][number];

/** Tous les autocollants, page après page. */
export const STICKERS: readonly StickerId[] = STICKER_PAGES.flatMap((p) => PAGES[p]);

export const stickersOf = (page: StickerPage): readonly StickerId[] => PAGES[page];

export const isStickerId = (v: unknown): v is StickerId => STICKERS.includes(v as StickerId);

export function pageOf(id: StickerId): StickerPage {
  for (const page of STICKER_PAGES) if (stickersOf(page).includes(id)) return page;
  throw new Error(`autocollant sans page : ${id}`);
}

/** `?stickers=all` ou `?stickers=cow,rain` (debug, pour la partie). */
export function parseStickers(raw: string): StickerId[] {
  if (raw.trim() === 'all') return [...STICKERS];
  const asked = new Set(raw.split(',').map((s) => s.trim()));
  return STICKERS.filter((id) => asked.has(id));
}
