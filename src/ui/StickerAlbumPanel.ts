import type { GameText } from '../i18n/game';
import {
  ALBUM_PAGES,
  STICKER_PAGES,
  STICKERS,
  type AlbumPageId,
  type StickerId,
  type StickerPage,
} from '../stickers/catalog';
import { albumPage, pageTurn, type AlbumSlot, type Owns } from '../stickers/pages';
import { JUKEBOX_COLOR, jukeboxSheetHtml, markJukebox, NOTE } from './jukeboxPage';
import type { MenuPanel } from './ParentMenu';
import { stickerUrl } from './StickerToast';
import './stickerAlbum.css';

/**
 * Chaque page : son onglet (un de ses autocollants, toujours en couleur) et sa couleur (bord,
 * onglet actif).
 */
const PAGE_LOOK: Readonly<
  Record<StickerPage, { readonly tab: StickerId; readonly color: string }>
> = {
  friends: { tab: 'cow', color: '#46a758' },
  places: { tab: 'station', color: '#3e8ede' },
  sky: { tab: 'rainbow', color: '#8e4ec6' },
  trips: { tab: 'desert', color: '#f76b15' },
};
const STAR =
  '<svg viewBox="0 0 24 24"><path d="M12 1.8l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.6l-6.3 3.6 1.5-7.1-5.4-4.9 7.2-.8z"/></svg>';
const TURN = '<svg viewBox="0 0 24 24"><path d="M15.5 3.5L7 12l8.5 8.5"/></svg>';
/** Inclinaison des cases : des autocollants collés à la main. */
const TILTS = [-4, 3, -2, 4, -3, 2, -1];

const slotHtml = (slot: AlbumSlot, i: number): string =>
  `<span class="sticker-slot${slot.owned ? ' owned' : ''}" data-sticker="${slot.id}" style="--tilt: ${TILTS[i % TILTS.length]}deg"><img src="${stickerUrl(slot.id)}" alt="" draggable="false" /></span>`;

/**
 * L'album d'autocollants (addendum 0.3 §7) : un livre ouvert, une page à la fois, sans aucun
 * texte. Gagnés en couleur, les autres en silhouette grise ; un onglet-icône par page ; une
 * étoile dorée sur une page complète (et sur son onglet). Le carnet est relu à chaque page.
 * `tabNames` : onglets en boutons, qui portent ces noms (menu parent) ; sans, simples icônes
 * (dépôt, ←/→ tournent les pages ; l'enfant ne lit pas).
 * `heard` (dépôt) : ajoute la page du juke-box, avec les musiques déjà entendues.
 */
export class StickerAlbum {
  readonly root: HTMLDivElement;
  private readonly sheet: HTMLElement;
  private readonly pages: readonly AlbumPageId[];
  private shown: AlbumPageId | null = null;
  private selected: string | null = null;
  private playing: string | null = null;

  constructor(
    container: HTMLElement,
    private readonly owns: Owns,
    tabNames: GameText['stickers']['pages'] | null = null,
    private readonly heard: (() => ReadonlySet<string>) | null = null,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'sticker-book';
    this.root.dataset.testid = 'sticker-book';
    this.pages = heard ? ALBUM_PAGES : STICKER_PAGES;
    const tag = tabNames ? 'button' : 'span';
    const tabHtml = (p: AlbumPageId) =>
      p === 'music'
        ? `<span class="sticker-tab" data-page="music">${NOTE}</span>`
        : `<${tag} class="sticker-tab" data-page="${p}"${tabNames ? ` type="button" aria-label="${tabNames[p]}"` : ''}><img src="${stickerUrl(PAGE_LOOK[p].tab)}" alt="" draggable="false" /><span class="sticker-star">${STAR}</span></${tag}>`;
    this.root.innerHTML = `
      <div class="sticker-tabs">${this.pages.map(tabHtml).join('')}</div>
      <div class="sticker-sheet" data-testid="sticker-sheet"></div>
      <span class="sticker-turn" data-dir="prev">${TURN}</span>
      <span class="sticker-turn" data-dir="next">${TURN}</span>`;
    container.appendChild(this.root);
    this.sheet = this.root.querySelector('.sticker-sheet') as HTMLElement;
  }

  /** Page ouverte, ou `null`. */
  get page(): AlbumPageId | null {
    return this.shown;
  }

  /** Ouvre le livre à cette page, ou la tourne (glissement du côté où l'on va). */
  show(page: AlbumPageId): void {
    const turn = pageTurn(this.pages, this.shown, page);
    this.shown = page;
    this.root.dataset.page = page;
    this.root.style.setProperty('--page', page === 'music' ? JUKEBOX_COLOR : PAGE_LOOK[page].color);
    for (const tab of this.root.querySelectorAll<HTMLElement>('.sticker-tab')) {
      const p = tab.dataset.page as AlbumPageId;
      tab.classList.toggle('active', p === page);
      tab.classList.toggle('complete', p !== 'music' && albumPage(p, this.owns).complete);
    }
    if (page === 'music') {
      this.sheet.classList.remove('complete');
      this.sheet.innerHTML = jukeboxSheetHtml(this.heard?.() ?? new Set());
      markJukebox(this.sheet, this.selected, this.playing);
    } else {
      const view = albumPage(page, this.owns);
      this.sheet.classList.toggle('complete', view.complete);
      this.sheet.innerHTML = `${view.slots.map(slotHtml).join('')}<span class="sticker-star sticker-page-star">${STAR}</span>`;
    }
    // Relance l'animation de la page.
    this.sheet.dataset.turn = '';
    void this.sheet.offsetWidth;
    this.sheet.dataset.turn = turn;
  }

  hide(): void {
    this.shown = null;
  }

  /** Juke-box : vignette désignée et musique qui joue (`null` : aucune). */
  jukebox(selected: string | null, playing: string | null): void {
    this.selected = selected;
    this.playing = playing;
    if (this.shown === 'music') markJukebox(this.sheet, selected, playing);
  }

  dispose(): void {
    this.root.remove();
  }
}

/**
 * L'album au dépôt (Menu l'ouvre) : le livre au centre, sur un fond assombri, sous le HUD dont
 * les boutons restent visibles (B, Y ou Menu le referment). Au doigt (addendum 0.8 C) : le fond
 * le referme (`data-pick`), le livre se glisse d'une page par geste (`data-swipe`), ses onglets
 * ouvrent leur page, ses flèches sont ←/→ (`data-touch`) ; les vignettes du juke-box se jouent.
 */
export class DepotStickerAlbum {
  private readonly overlay: HTMLDivElement;
  private readonly book: StickerAlbum;
  private selected: string | null = null;
  private playing: string | null = null;

  constructor(uiRoot: HTMLElement, owns: Owns, heard: () => ReadonlySet<string>) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'sticker-album';
    this.overlay.dataset.testid = 'sticker-album';
    this.overlay.dataset.pick = 'close';
    uiRoot.prepend(this.overlay);
    this.book = new StickerAlbum(this.overlay, owns, null, heard);
    const root = this.book.root;
    root.dataset.swipe = 'once';
    // Un toucher sur le livre, hors des onglets et des vignettes, ne referme rien.
    root.dataset.pick = '';
    for (const tab of root.querySelectorAll<HTMLElement>('.sticker-tab')) {
      tab.dataset.pick = `page:${tab.dataset.page ?? ''}`;
    }
    for (const turn of root.querySelectorAll<HTMLElement>('.sticker-turn')) {
      turn.dataset.touch = turn.dataset.dir === 'prev' ? 'T_LEFT' : 'T_RIGHT';
    }
  }

  /** La page ouverte, ou `null` (refermé). */
  set(page: AlbumPageId | null): void {
    this.overlay.classList.toggle('open', page !== null);
    if (page) this.book.show(page);
    else this.book.hide();
  }

  /** Juke-box : la musique désignée sur sa page. */
  select(key: string | null): void {
    this.selected = key;
    this.book.jukebox(key, this.playing);
  }

  /** Juke-box : la musique qui joue (`null` : celle du dépôt). */
  play(key: string | null): void {
    this.playing = key;
    this.book.jukebox(this.selected, key);
  }

  dispose(): void {
    this.overlay.remove();
  }
}

/**
 * L'album dans le menu parent (« Album… ») : le même livre, en lecture ; les onglets sont des
 * boutons (souris, ou ↑/↓ et A à la manette) ; Échap, B ou « Retour » ferment le panneau.
 */
export class StickerAlbumPanel implements MenuPanel {
  private readonly root: HTMLDivElement;
  private readonly book: StickerAlbum;
  private readonly count: HTMLElement;
  private readonly text: GameText['stickers'];
  private openValue = false;

  constructor(
    container: HTMLElement,
    private readonly owns: Owns,
    { stickers: t, common }: GameText,
    private readonly closed: () => void,
  ) {
    this.text = t;
    this.root = document.createElement('div');
    this.root.className = 'parent-card sticker-album-parent';
    this.root.dataset.testid = 'parent-sticker-album';
    this.root.innerHTML = `
      <h2>${t.heading}</h2>
      <p class="parent-help" data-testid="sticker-count"></p>
      <div class="sticker-album-holder"></div>
      <div class="parent-actions">
        <button type="button" class="parent-ok" data-action="back" data-testid="sticker-album-back">${common.back}</button>
      </div>`;
    container.appendChild(this.root);
    this.count = this.root.querySelector('[data-testid="sticker-count"]') as HTMLElement;
    const holder = this.root.querySelector('.sticker-album-holder') as HTMLElement;
    this.book = new StickerAlbum(holder, owns, t.pages);
    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('keydown', this.onKeyDown);
  }

  get open(): boolean {
    return this.openValue;
  }

  show(): void {
    if (this.openValue) return;
    this.openValue = true;
    this.root.classList.add('open');
    const n = STICKERS.filter(this.owns).length;
    this.count.textContent = this.text.count(n, STICKERS.length);
    this.book.show(this.book.page ?? STICKER_PAGES[0]);
  }

  close(): void {
    if (!this.openValue) return;
    this.openValue = false;
    this.root.classList.remove('open');
    this.closed();
  }

  dispose(): void {
    this.book.dispose();
    this.root.remove();
  }

  private readonly onClick = (e: Event): void => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-action="back"]')) {
      this.close();
      return;
    }
    const tab = target.closest<HTMLElement>('.sticker-tab');
    if (tab) this.book.show(tab.dataset.page as StickerPage);
  };

  /** Échap ferme le panneau (pas le menu). */
  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    this.close();
  };
}
