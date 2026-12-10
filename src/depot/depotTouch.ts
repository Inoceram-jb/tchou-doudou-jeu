import { BASE_COLORS, type BaseColor } from '../models/palette';
import { ALBUM_PAGES, type AlbumPageId } from '../stickers/catalog';
import type { DepotTouch } from './DepotLogic';

/**
 * Clé `data-pick` d'un élément du dépôt (addendum 0.8 C) → ce que le doigt touche :
 * `close` (hors de la page de l'album), `page:<page>` (onglet), `tile:<musique>` (juke-box),
 * `paint:<couleur>` (pot de peinture), `letter:<A à Z>` (rangée des lettres, 0.9 D1). `null` : clé
 * inconnue.
 */
export function depotTouchOf(key: string): DepotTouch | null {
  if (key === 'close') return { type: 'close' };
  const [kind, value = ''] = key.split(':', 2);
  switch (kind) {
    case 'page':
      return (ALBUM_PAGES as readonly string[]).includes(value)
        ? { type: 'page', page: value as AlbumPageId }
        : null;
    case 'tile':
      return value ? { type: 'tile', key: value } : null;
    case 'paint':
      return (BASE_COLORS as readonly string[]).includes(value)
        ? { type: 'paint', color: value as BaseColor }
        : null;
    case 'letter':
      return /^[A-Z]$/.test(value) ? { type: 'letter', letter: value } : null;
    default:
      return null;
  }
}
