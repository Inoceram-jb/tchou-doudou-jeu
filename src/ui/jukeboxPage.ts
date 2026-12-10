import { JUKEBOX_TRACKS, type JukeboxTrack } from '../audio/jukebox';
import { stickerUrl } from './StickerToast';
import './jukebox.css';

/**
 * Page du juke-box dans l'album du dépôt (addendum 0.6 §5 quinquies), sans texte : une vignette
 * par musique (l'autocollant du biome, un soleil ou une lune ; la gare pour le dépôt, la nuit
 * pour la berceuse). Entendue : en couleur ; sinon, silhouette grise. La vignette désignée
 * ressort ; celle qui joue porte une note qui danse.
 */
export const JUKEBOX_COLOR = '#d6409f';

/** Note de musique : onglet de la page et vignette qui joue. */
export const NOTE =
  '<svg viewBox="0 0 24 24"><path d="M9 17.5V5.2l11-2.2v12"/><circle cx="6.5" cy="17.5" r="3"/><circle cx="17.5" cy="15" r="3"/></svg>';
const SUN =
  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1"/></svg>';
const MOON =
  '<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';

const tileHtml = (track: JukeboxTrack, heard: boolean): string => {
  const time =
    track.time === null
      ? ''
      : `<span class="jukebox-time" data-time="${track.time}">${track.time === 'day' ? SUN : MOON}</span>`;
  // `data-pick` : une vignette touchée au doigt est désignée et jouée (addendum 0.8 C).
  return `<span class="jukebox-tile${heard ? ' heard' : ''}" data-track="${track.key}" data-pick="tile:${track.key}"><img src="${stickerUrl(track.picture)}" alt="" draggable="false" />${time}<span class="jukebox-note">${NOTE}</span></span>`;
};

/** Les 16 vignettes, dans l'ordre du juke-box. */
export function jukeboxSheetHtml(heard: ReadonlySet<string>): string {
  return `<div class="jukebox-grid" data-testid="jukebox">${JUKEBOX_TRACKS.map((t) => tileHtml(t, heard.has(t.key))).join('')}</div>`;
}

/** Vignette désignée (`selected`) et vignette qui joue (`playing`). */
export function markJukebox(
  sheet: HTMLElement,
  selected: string | null,
  playing: string | null,
): void {
  for (const tile of sheet.querySelectorAll<HTMLElement>('.jukebox-tile')) {
    tile.classList.toggle('selected', tile.dataset.track === selected);
    tile.classList.toggle('playing', tile.dataset.track === playing);
  }
}
