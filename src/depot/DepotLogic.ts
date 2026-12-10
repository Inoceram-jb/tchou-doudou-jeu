import type { Action, ActionPhase } from '../input/actions';
import { BASE_COLORS, type BaseColor } from '../models/palette';
import type { SurpriseId } from '../unlocks/UnlockRules';
import { HATS, type DriverLook, type HatId, type WhistleVariant } from '../save/schema';
import {
  gridEntry,
  gridMove,
  JUKEBOX_COLUMNS,
  JUKEBOX_TRACKS,
  type JukeboxTrack,
} from '../audio/jukebox';
import { ALBUM_PAGES, STICKER_PAGES, type AlbumPageId } from '../stickers/catalog';
import {
  LOCKED_BY,
  LOCO_IDS,
  MAX_WAGONS,
  WAGON_KINDS,
  type LocoId,
  type TrainConfig,
  type WagonConfig,
  type WagonKind,
} from '../train/catalog';

export type DepotStep = 'loco' | 'wagons';
export type HatHint = 'off' | 'on' | 'invite';

/** Une case de l'étagère : le type de wagon et la couleur proposée. */
export interface ShelfItem {
  readonly kind: WagonKind;
  readonly color: BaseColor;
}

/** Ce que le dépôt doit montrer, faire entendre ou dire après une action. */
export type DepotEffect =
  | { readonly type: 'locoShown'; readonly loco: LocoId }
  | { readonly type: 'locoChosen'; readonly loco: LocoId }
  | { readonly type: 'backToLoco'; readonly loco: LocoId }
  | { readonly type: 'shelfMoved'; readonly kind: WagonKind }
  | { readonly type: 'colorChanged'; readonly color: BaseColor }
  | { readonly type: 'letterChanged'; readonly letter: string }
  | { readonly type: 'wagonAttached'; readonly wagon: WagonConfig; readonly count: number }
  | { readonly type: 'wagonRemoved'; readonly count: number }
  | { readonly type: 'trainFull' }
  | { readonly type: 'whistle'; readonly loco: LocoId; readonly variant: WhistleVariant }
  | { readonly type: 'whistleChanged'; readonly variant: WhistleVariant }
  | { readonly type: 'hatChanged'; readonly hat: HatId }
  | { readonly type: 'albumOpened'; readonly page: AlbumPageId }
  | { readonly type: 'albumTurned'; readonly page: AlbumPageId }
  | { readonly type: 'jukeboxMoved'; readonly key: string }
  | { readonly type: 'jukeboxPlay'; readonly key: string }
  | { readonly type: 'albumClosed' }
  | { readonly type: 'wagonPainted'; readonly color: BaseColor }
  | { readonly type: 'wagonLettered'; readonly letter: string }
  | { readonly type: 'exit'; readonly config: TrainConfig };

/** Rangée des lettres au doigt (0.9 D1) : les lettres trouvées, et celle du dernier wagon. */
export interface LetterRow {
  readonly letters: readonly string[];
  readonly current: string | null;
}

/**
 * Ce que le doigt touche au dépôt (addendum 0.8 C, maquette validée) : une loco de la plaque, une
 * case de l'étagère, un véhicule du train (0 : la loco), un pot de peinture, une lettre de la
 * rangée (0.9 D1), un onglet ou une vignette de l'album, un toucher hors de la page ; ou un glissé
 * (`dir` : sens du doigt).
 */
export type DepotTouch =
  | { readonly type: 'loco'; readonly loco: LocoId }
  | { readonly type: 'shelf'; readonly slot: number }
  | { readonly type: 'train'; readonly vehicle: number }
  | { readonly type: 'paint'; readonly color: BaseColor }
  | { readonly type: 'letter'; readonly letter: string }
  | { readonly type: 'page'; readonly page: AlbumPageId }
  | { readonly type: 'tile'; readonly key: string }
  | { readonly type: 'swipe'; readonly dir: 1 | -1 }
  | { readonly type: 'close' };

const wrap = (i: number, n: number): number => ((i % n) + n) % n;

/**
 * Logique pure du dépôt (GDD §8.3). Étape 1 : ←/→ font défiler les locos, A valide.
 * Étape 2 : ←/→ parcourent l'étagère, ↑/↓ changent la couleur (ou la lettre du wagon-lettres),
 * A attache, B retire le dernier wagon (sans wagon : retour au choix de la loco).
 * Y : on repart. Menu ouvre l'album d'autocollants (addendum 0.3 §7) : ←/→ tournent les pages,
 * B, Y ou Menu le referment, rien d'autre ne fait rien ; sa dernière page est le juke-box
 * (addendum 0.6 §5 quinquies), une grille : les quatre flèches s'y déplacent, ←/→ n'en sortent
 * que par son bord ; A joue une musique entendue.
 * Un bouton maintenu ne répète pas.
 * Surprises (GDD §12) : la loco Étoile et le wagon arc-en-ciel n'apparaissent qu'une fois
 * débloqués ; ↑/↓ ne changent rien au wagon arc-en-ciel (il a toutes les couleurs). Sifflet
 * canard débloqué : chaque X passe du sifflet de la loco au canard et inversement. Chapeaux
 * débloqués : ↑/↓ à l'étape loco changent le chapeau du conducteur.
 */
export class DepotLogic {
  private stepValue: DepotStep = 'loco';
  private locoIndex: number;
  private shelfIndex = 0;
  /** Couleur proposée pour chaque type de wagon de l'étagère (mémorisée en la parcourant). */
  private readonly shelfColors: BaseColor[] = WAGON_KINDS.map(
    (_, i) => BASE_COLORS[i % BASE_COLORS.length] as BaseColor,
  );
  private letterIndex = 0;
  /** Lettres trouvées, lues à l'ouverture : on n'en trouve pas au dépôt. */
  private readonly found: readonly string[];
  private row: LetterRow | null = null;
  /** Page de l'album ouverte, ou `null` (album fermé). */
  private album: AlbumPageId | null = null;
  /** Case désignée dans la grille du juke-box (`JUKEBOX_TRACKS`), ou `null` (jamais ouverte). */
  private jukebox: number | null = null;
  private readonly lookValue: DriverLook;
  private readonly wagons: WagonConfig[];

  constructor(
    start: TrainConfig,
    collectedLetters: () => readonly string[],
    private readonly unlocked: (id: SurpriseId) => boolean = () => false,
    look: DriverLook = { whistle: 'normal', hat: 'none' },
    /** Musiques déjà entendues (juke-box). */
    private readonly heardMusic: () => ReadonlySet<string> = () => new Set(),
  ) {
    this.lookValue = { ...look };
    this.found = collectedLetters();
    this.locoIndex = Math.max(0, LOCO_IDS.indexOf(start.loco));
    this.wagons = start.wagons.slice(0, MAX_WAGONS).map((w) => ({ ...w }));
  }

  get step(): DepotStep {
    return this.stepValue;
  }

  get shownLoco(): LocoId {
    return LOCO_IDS[this.locoIndex] as LocoId;
  }

  get shelfKind(): WagonKind {
    return WAGON_KINDS[this.shelfIndex] as WagonKind;
  }

  /** Cases de l'étagère (wagons disponibles), dans l'ordre. */
  get shelf(): ShelfItem[] {
    const items: ShelfItem[] = [];
    WAGON_KINDS.forEach((kind, i) => {
      if (this.available(kind)) items.push({ kind, color: this.shelfColors[i] as BaseColor });
    });
    return items;
  }

  /** Case sélectionnée de l'étagère (rang parmi les wagons disponibles). */
  get shelfSlot(): number {
    let slot = 0;
    for (let i = 0; i < this.shelfIndex; i++) {
      if (this.available(WAGON_KINDS[i] as WagonKind)) slot++;
    }
    return slot;
  }

  get shelfColor(): BaseColor {
    return this.shelfColors[this.shelfIndex] as BaseColor;
  }

  /** Lettre proposée pour le wagon-lettres, ou `null` si aucune n'est encore collectée. */
  get shelfLetter(): string | null {
    const letters = this.found;
    return letters.length === 0
      ? null
      : (letters[wrap(this.letterIndex, letters.length)] as string);
  }

  /** Sifflet et chapeau choisis. */
  get look(): DriverLook {
    return { ...this.lookValue };
  }

  /**
   * Indice du HUD pour les chapeaux : ↑/↓ à l'étape loco, une fois débloqués ; il invite (pulse)
   * tant que le conducteur n'a pas de chapeau.
   */
  get hatHint(): HatHint {
    if (this.stepValue !== 'loco' || !this.unlocked('hats')) return 'off';
    return this.lookValue.hat === 'none' ? 'invite' : 'on';
  }

  /** Ce qu'on entendra en appuyant sur X (icône du HUD). */
  get nextWhistle(): WhistleVariant {
    const toDuck = this.unlocked('duckWhistle') && this.lookValue.whistle === 'normal';
    return toDuck ? 'duck' : 'normal';
  }

  get config(): TrainConfig {
    return { loco: this.shownLoco, wagons: this.wagons.map((w) => ({ ...w })) };
  }

  /** Page de l'album ouverte, ou `null`. */
  get albumPage(): AlbumPageId | null {
    return this.album;
  }

  /** Musique désignée au juke-box, ou `null` (page jamais ouverte). */
  get jukeboxKey(): string | null {
    return this.jukebox === null ? null : (JUKEBOX_TRACKS[this.jukebox] as JukeboxTrack).key;
  }

  /** Couleur du dernier wagon, que les pots repeignent ; `null` : rien à peindre (pots cachés). */
  get paintable(): BaseColor | null {
    const last = this.wagons.at(-1);
    const shown = this.stepValue === 'wagons' && this.album === null;
    return shown && last && last.kind !== 'rainbow' ? last.color : null;
  }

  /**
   * Rangée des lettres au doigt (0.9 D1, sous les pots) : quand le dernier wagon est un
   * wagon-lettres, les lettres trouvées et la sienne ; `null` : cachée. Lue à chaque image : le
   * même objet tant que rien ne change.
   */
  get letterRow(): LetterRow | null {
    const last = this.wagons.at(-1);
    const shown = this.stepValue === 'wagons' && this.album === null;
    if (!shown || last?.kind !== 'letters' || this.found.length === 0) return null;
    const current = last.letter ?? null;
    if (this.row?.current !== current) this.row = { letters: this.found, current };
    return this.row;
  }

  /** Un toucher du doigt (addendum 0.8 C) : les mêmes effets que les boutons. */
  touch(t: DepotTouch): DepotEffect[] {
    if (this.album !== null) return this.touchAlbum(t, this.album);
    const loco = this.stepValue === 'loco';
    switch (t.type) {
      case 'loco': {
        const i = LOCO_IDS.indexOf(t.loco);
        if (!loco || !this.available(t.loco)) return [];
        if (i === this.locoIndex) return this.onLocoStep('ACCELERATE');
        this.locoIndex = i;
        return [{ type: 'locoShown', loco: this.shownLoco }];
      }
      case 'swipe':
        return loco ? this.onLocoStep(t.dir < 0 ? 'JUNCTION_RIGHT' : 'JUNCTION_LEFT') : [];
      case 'shelf':
        return loco ? [] : this.touchShelf(t.slot);
      case 'train':
        return !loco && t.vehicle === this.wagons.length ? this.onWagonStep('BRAKE') : [];
      case 'paint': {
        const last = this.wagons.at(-1);
        if (this.paintable === null || !last) return [];
        this.wagons[this.wagons.length - 1] = { ...last, color: t.color };
        return [{ type: 'wagonPainted', color: t.color }];
      }
      case 'letter': {
        const last = this.wagons.at(-1);
        if (!this.letterRow?.letters.includes(t.letter) || !last) return [];
        this.wagons[this.wagons.length - 1] = { ...last, letter: t.letter };
        return [{ type: 'wagonLettered', letter: t.letter }];
      }
      default:
        return [];
    }
  }

  handle(action: Action, phase: ActionPhase): DepotEffect[] {
    if (phase !== 'press') return [];
    if (this.album !== null) return this.onAlbum(action, this.album);
    switch (action) {
      case 'DEPOT':
        this.album = STICKER_PAGES[0];
        return [{ type: 'albumOpened', page: this.album }];
      case 'CAMERA':
        return [{ type: 'exit', config: this.config }];
      case 'WHISTLE':
        return this.whistle();
      default:
        return this.stepValue === 'loco' ? this.onLocoStep(action) : this.onWagonStep(action);
    }
  }

  private onAlbum(action: Action, page: AlbumPageId): DepotEffect[] {
    if (page === 'music' && this.jukebox !== null) {
      const moved = this.onJukebox(action, this.jukebox);
      if (moved) return moved;
    }
    switch (action) {
      case 'JUNCTION_LEFT':
      case 'JUNCTION_RIGHT':
        return this.turnPage(page, action === 'JUNCTION_RIGHT' ? 1 : -1);
      case 'BRAKE':
      case 'CAMERA':
      case 'DEPOT':
        return this.closeAlbum();
      default:
        return [];
    }
  }

  /** Album ouvert, au doigt : onglet, glissé (vers la gauche : page suivante), vignette, fermer. */
  private touchAlbum(t: DepotTouch, page: AlbumPageId): DepotEffect[] {
    switch (t.type) {
      case 'page': {
        if (t.page === page) return [];
        this.album = t.page;
        if (t.page === 'music') this.enterJukebox('left');
        return [{ type: 'albumTurned', page: t.page }];
      }
      case 'swipe':
        return this.turnPage(page, t.dir < 0 ? 1 : -1);
      case 'tile': {
        const i = JUKEBOX_TRACKS.findIndex((track) => track.key === t.key);
        if (page !== 'music' || i < 0 || !this.heardMusic().has(t.key)) return [];
        const moved = i !== this.jukebox;
        this.jukebox = i;
        const play: DepotEffect = { type: 'jukeboxPlay', key: t.key };
        return moved ? [{ type: 'jukeboxMoved', key: t.key }, play] : [play];
      }
      case 'close':
        return this.closeAlbum();
      default:
        return [];
    }
  }

  private turnPage(page: AlbumPageId, delta: 1 | -1): DepotEffect[] {
    const turned = wrap(ALBUM_PAGES.indexOf(page) + delta, ALBUM_PAGES.length);
    this.album = ALBUM_PAGES[turned] as AlbumPageId;
    if (this.album === 'music') this.enterJukebox(delta === 1 ? 'left' : 'right');
    return [{ type: 'albumTurned', page: this.album }];
  }

  private closeAlbum(): DepotEffect[] {
    this.album = null;
    return [{ type: 'albumClosed' }];
  }

  /**
   * Une case de l'étagère touchée : son wagon s'accroche tout de suite. Le wagon-lettres prend la
   * lettre proposée, puis propose la suivante (à la suite, ils écrivent le prénom).
   */
  private touchShelf(slot: number): DepotEffect[] {
    const item = this.shelf[slot];
    if (!item) return [];
    if (this.wagons.length >= MAX_WAGONS) return [{ type: 'trainFull' }];
    this.shelfIndex = WAGON_KINDS.indexOf(item.kind);
    const attached = this.attach();
    if (item.kind === 'letters') this.letterIndex++;
    return [...attached, { type: 'shelfMoved', kind: item.kind }];
  }

  /** Arrivée sur le juke-box par son bord ; la rangée est gardée (la 1re fois : une entendue). */
  private enterJukebox(side: 'left' | 'right'): void {
    if (this.jukebox === null) {
      const heard = this.heardMusic();
      this.jukebox = Math.max(
        0,
        JUKEBOX_TRACKS.findIndex((t) => heard.has(t.key)),
      );
    }
    this.jukebox = gridEntry(this.jukebox, side);
  }

  /**
   * Page du juke-box (grille) : les quatre flèches déplacent la vignette désignée, ←/→ sortent
   * de la page par son bord (`null` : l'album s'en charge) ; A joue une musique entendue. Le
   * bouton unique des phares descend en boucle.
   */
  private onJukebox(action: Action, index: number): DepotEffect[] | null {
    const move = (to: number | 'out'): DepotEffect[] | null => {
      if (to === 'out') return null;
      if (to === index) return [];
      this.jukebox = to;
      return [{ type: 'jukeboxMoved', key: (JUKEBOX_TRACKS[to] as JukeboxTrack).key }];
    };
    switch (action) {
      case 'JUNCTION_LEFT':
        return move(gridMove(index, 'left'));
      case 'JUNCTION_RIGHT':
        return move(gridMove(index, 'right'));
      case 'LIGHTS_ON':
        return move(gridMove(index, 'up'));
      case 'LIGHTS_OFF':
        return move(gridMove(index, 'down'));
      case 'LIGHTS_TOGGLE': {
        const down = gridMove(index, 'down');
        return move(down === index ? index % JUKEBOX_COLUMNS : down);
      }
      case 'ACCELERATE': {
        const key = (JUKEBOX_TRACKS[index] as JukeboxTrack).key;
        return this.heardMusic().has(key) ? [{ type: 'jukeboxPlay', key }] : [];
      }
      default:
        return null;
    }
  }

  private onLocoStep(action: Action): DepotEffect[] {
    switch (action) {
      case 'JUNCTION_LEFT':
      case 'JUNCTION_RIGHT':
        this.locoIndex = this.next(LOCO_IDS, this.locoIndex, action === 'JUNCTION_RIGHT' ? 1 : -1);
        return [{ type: 'locoShown', loco: this.shownLoco }];
      case 'LIGHTS_ON':
      case 'LIGHTS_TOGGLE':
        return this.changeHat(1);
      case 'LIGHTS_OFF':
        return this.changeHat(-1);
      case 'ACCELERATE':
        this.stepValue = 'wagons';
        return [{ type: 'locoChosen', loco: this.shownLoco }];
      default:
        return [];
    }
  }

  private onWagonStep(action: Action): DepotEffect[] {
    switch (action) {
      case 'JUNCTION_LEFT':
      case 'JUNCTION_RIGHT':
        this.shelfIndex = this.next(
          WAGON_KINDS,
          this.shelfIndex,
          action === 'JUNCTION_RIGHT' ? 1 : -1,
        );
        return [{ type: 'shelfMoved', kind: this.shelfKind }];
      case 'LIGHTS_ON':
      case 'LIGHTS_TOGGLE':
        return this.cycle(1);
      case 'LIGHTS_OFF':
        return this.cycle(-1);
      case 'ACCELERATE':
        return this.attach();
      case 'BRAKE':
        if (this.wagons.length === 0) {
          this.stepValue = 'loco';
          return [{ type: 'backToLoco', loco: this.shownLoco }];
        }
        this.wagons.pop();
        return [{ type: 'wagonRemoved', count: this.wagons.length }];
      default:
        return [];
    }
  }

  /** X : siffle ; avec le canard débloqué, passe d'abord du sifflet au canard (ou l'inverse). */
  private whistle(): DepotEffect[] {
    const effects: DepotEffect[] = [];
    if (this.unlocked('duckWhistle')) {
      this.lookValue.whistle = this.lookValue.whistle === 'duck' ? 'normal' : 'duck';
      effects.push({ type: 'whistleChanged', variant: this.lookValue.whistle });
    }
    effects.push({ type: 'whistle', loco: this.shownLoco, variant: this.lookValue.whistle });
    return effects;
  }

  /** ↑/↓ à l'étape loco : chapeau suivant du conducteur (une fois débloqués). */
  private changeHat(delta: number): DepotEffect[] {
    if (!this.unlocked('hats')) return [];
    const i = HATS.indexOf(this.lookValue.hat);
    this.lookValue.hat = HATS[wrap(i + delta, HATS.length)] as HatId;
    return [{ type: 'hatChanged', hat: this.lookValue.hat }];
  }

  /** Une surprise n'est au dépôt qu'une fois débloquée. */
  private available(id: LocoId | WagonKind): boolean {
    const surprise = LOCKED_BY[id];
    return surprise === undefined || this.unlocked(surprise);
  }

  /** Rang suivant (en boucle) dans `list`, en sautant ce qui n'est pas disponible. */
  private next(list: readonly (LocoId | WagonKind)[], from: number, delta: number): number {
    let i = from;
    for (let n = 0; n < list.length; n++) {
      i = wrap(i + delta, list.length);
      if (this.available(list[i] as LocoId | WagonKind)) return i;
    }
    return from;
  }

  /** ↑/↓ : lettre suivante du wagon-lettres s'il y en a, sinon couleur suivante. */
  private cycle(delta: number): DepotEffect[] {
    if (this.shelfKind === 'rainbow') return [];
    const letters = this.found;
    if (this.shelfKind === 'letters' && letters.length > 0) {
      this.letterIndex = wrap(this.letterIndex + delta, letters.length);
      return [{ type: 'letterChanged', letter: this.shelfLetter as string }];
    }
    const i = BASE_COLORS.indexOf(this.shelfColor);
    this.shelfColors[this.shelfIndex] = BASE_COLORS[
      wrap(i + delta, BASE_COLORS.length)
    ] as BaseColor;
    return [{ type: 'colorChanged', color: this.shelfColor }];
  }

  private attach(): DepotEffect[] {
    if (this.wagons.length >= MAX_WAGONS) return [{ type: 'trainFull' }];
    const letter = this.shelfKind === 'letters' ? this.shelfLetter : null;
    const wagon: WagonConfig = letter
      ? { kind: this.shelfKind, color: this.shelfColor, letter }
      : { kind: this.shelfKind, color: this.shelfColor };
    this.wagons.push(wagon);
    return [{ type: 'wagonAttached', wagon: { ...wagon }, count: this.wagons.length }];
  }
}
