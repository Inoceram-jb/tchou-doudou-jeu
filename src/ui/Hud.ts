import type { CameraMode } from '../camera/CameraRig';
import type { GameText } from '../i18n/game';
import type { Locale } from '../i18n/locale';
import type { Notch } from '../train/SpeedController';
import { P1_KEYBOARD, P1_PAD, type BindingSet } from '../input/bindings';
import { keyLabelsVersion } from '../input/keyLabels';
import {
  drawGlyph,
  FACE_POSITIONS,
  hudGlyphs,
  hudPlaces,
  menuGlyph,
  type GlyphFamily,
} from './buttonGlyphs';
import './hud.css';

export type JunctionSide = 'left' | 'right';
export interface JunctionArrow {
  /** Couleur CSS de la branche. */
  readonly color: string;
  /** Icône de destination (emoji). */
  readonly icon: string;
}

/** Icônes des actions (aussi dans le panneau des touches du menu parent). */
export const ICONS = {
  arrow: '<svg viewBox="0 0 24 24"><path d="M12 3l8 9h-5v9H9v-9H4z"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><polygon points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8"/></svg>',
  whistle:
    '<svg viewBox="0 0 24 24"><path d="M9 18.5a3 3 0 1 1-2-2.83V5l11-2v12.5a3 3 0 1 1-2-2.83V6.6l-7 1.3z"/></svg>',
  camera:
    '<svg viewBox="0 0 24 24"><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4" fill="#fff"/></svg>',
  reverse: '<svg viewBox="0 0 24 24"><path d="M3 12l9-8v5h9v6h-9v5z"/></svg>',
  left: '<svg viewBox="0 0 24 24"><path d="M2 12l10-9v6h10v6H12v6z"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M22 12l-10-9v6H2v6h10v6z"/></svg>',
  speaker:
    '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  /** Une petite loco qui file (Y au dépôt : on repart). */
  go: '<svg class="hud-go" viewBox="0 0 24 24"><path d="M8.5 4.5h4.5v4.2h3.2V5.8h3v2.9H21v7.8H8.5z"/><circle cx="11.6" cy="18.2" r="2.7"/><circle cx="18" cy="18.2" r="2.7"/><path d="M1.5 7.5h4.5M.8 11.5h5.2M1.5 15.5h4.5" stroke="#d99a00" stroke-width="2.2" stroke-linecap="round"/></svg>',
  /** Un livre ouvert (Menu au dépôt : l'album d'autocollants). */
  book: '<svg viewBox="0 0 24 24"><path d="M12 6.4C9.9 4.7 7 4.2 2.4 4.5v13.8c4.6-.3 7.5.2 9.6 1.9 2.1-1.7 5-2.2 9.6-1.9V4.5C17 4.2 14.1 4.7 12 6.4z"/><path d="M12 7v12.6" stroke="#fff" stroke-width="1.4"/></svg>',
} as const;

/**
 * Y : changer de vue sur la voie, faire partir le train au dépôt (retour de recette : l'appareil
 * photo n'y voulait rien dire), refermer l'album (le panneau stop, comme B).
 * X : le sifflet, ou le canard si c'est lui qu'on entendra.
 */
const BUTTONS = [
  {
    position: 'Y',
    touch: 'T_CAMERA',
    icon: `${ICONS.camera}${ICONS.go}<span class="hud-close">${ICONS.stop}</span>`,
  },
  {
    position: 'X',
    touch: 'T_WHISTLE',
    icon: `${ICONS.whistle}<span class="hud-duck emoji">🦆</span>`,
  },
  { position: 'B', touch: 'T_BRAKE', icon: ICONS.stop },
  { position: 'A', touch: 'T_ACCELERATE', icon: ICONS.arrow },
] as const;

/**
 * Icône de la vue active (GDD §7), affichée 1,5 s après un appui sur Y. La latérale gauche
 * reprend 👀, en miroir (`hud.css`).
 */
export const CAMERA_ICON: Readonly<Record<CameraMode, string>> = {
  chase: '🚂',
  dioramaLeft: '👀',
  diorama: '👀',
  cab: '👷',
  sky: '🦅',
  cinematic: '🎬',
};
const CAMERA_ICON_MS = 1500;
/** Vol de la lettre du ballon jusqu'à l'album (ms). */
const FLY_MS = 1300;
/** Couleurs des cases de l'album, dans l'ordre (les 6 couleurs de base) ; aussi la rangée du dépôt. */
export const SLOT_COLORS = ['#E5484D', '#3E8EDE', '#FFC53D', '#46A758', '#F76B15', '#8E4EC6'];

/** Ce que le HUD affiche de l'album (GDD §9) : un `LetterAlbum`. */
export interface AlbumView {
  readonly nameSlots: readonly string[];
  readonly nameFilled: number;
  readonly restSlots: readonly string[];
  restFilled(letter: string): boolean;
}
/** Grand chiffre du comptage des wagons (GDD §8.3, §10.1 : on montre et on dit). */
const COUNT_MS = 1400;

/** Crans affichés : flèche arrière, tortue, lièvre, guépard (GDD §3.1, §9). */
const NOTCH_SLOTS: readonly { notch: Notch; html: string }[] = [
  { notch: -1, html: ICONS.reverse },
  { notch: 1, html: '<span class="emoji">🐢</span>' },
  { notch: 2, html: '<span class="emoji">🐇</span>' },
  { notch: 3, html: '<span class="emoji">🐆</span>' },
];

/**
 * HUD de l'enfant : uniquement des icônes et des pastilles rondes aux couleurs des boutons
 * (GDD §2, §9). Seules les lettres des boutons apparaissent, comme sur la manette.
 * Le DOM n'est touché qu'aux changements d'état.
 */
export class Hud {
  private readonly root: HTMLDivElement;
  private readonly notchEls = new Map<Notch, HTMLElement>();
  private readonly buttonA: HTMLElement;
  private readonly buttonB: HTMLElement;
  private readonly state = new Map<string, unknown>();
  private cameraTimer: ReturnType<typeof setTimeout> | null = null;
  private countTimer: ReturnType<typeof setTimeout> | null = null;
  private helpTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(parent: HTMLElement, onSoundClick: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.innerHTML = `
      <div class="hud-start" data-testid="hud-start">
        <div class="pastille pastille-a hud-start-a" data-position="A" data-touch="T_ACCELERATE"></div>
      </div>
      <div class="hud-notches" data-testid="hud-notches">
        ${NOTCH_SLOTS.map((s) => `<div class="notch" data-notch="${s.notch}">${s.html}</div>`).join('')}
      </div>
      <div class="hud-buttons" data-testid="hud-buttons">
        ${BUTTONS.map((b) => {
          const id = b.position.toLowerCase();
          return `<div class="hud-button hud-button-${id}" data-touch="${b.touch}">
            <div class="pastille pastille-${id}" data-position="${b.position}"></div>
            <div class="hud-icon">${b.icon}</div>
          </div>`;
        }).join('')}
      </div>
      <div class="hud-album-key" data-testid="hud-album-key" data-touch="T_DEPOT">
        <div class="pastille pastille-menu"></div>
        <div class="hud-icon">${ICONS.book}</div>
      </div>
      <div class="hud-hat" data-testid="hud-hat" data-touch="T_HAT">
        <div class="hud-dpad"></div>
        <div class="hud-icon emoji">🎩</div>
      </div>
      <div class="hud-junction" data-testid="hud-junction">
        <div class="junction-arrow" data-side="left" data-touch="T_LEFT">${ICONS.left}<span class="junction-icon emoji"></span><span class="junction-help emoji">👆</span></div>
        <div class="junction-arrow" data-side="right" data-touch="T_RIGHT">${ICONS.right}<span class="junction-icon emoji"></span><span class="junction-help emoji">👆</span></div>
      </div>
      <div class="hud-pad-lost emoji" data-testid="hud-pad-lost">🎮</div>
      <div class="hud-camera emoji" data-testid="hud-camera"></div>
      <div class="hud-count" data-testid="hud-count"></div>
      <div class="hud-album" data-testid="hud-album"><div class="album-row album-name"></div><div class="album-row album-rest"></div></div>
      <div class="hud-wagons" data-testid="hud-wagons"><span class="emoji">🚃</span><span class="hud-wagons-n"></span></div>
      <div class="hud-fade" data-testid="hud-fade"></div>
      <button class="hud-sound" type="button" data-testid="hud-sound">${ICONS.speaker}</button>
    `;
    parent.appendChild(this.root);
    for (const el of this.root.querySelectorAll<HTMLElement>('.notch')) {
      this.notchEls.set(Number(el.dataset.notch) as Notch, el);
    }
    this.buttonA = this.root.querySelector('.hud-button-a') as HTMLElement;
    this.buttonB = this.root.querySelector('.hud-button-b') as HTMLElement;
    this.root.querySelector('.hud-sound')?.addEventListener('click', onSoundClick);
    // Aucune manette n'est J1 avant son premier appui : les touches du clavier d'abord.
    this.setPadFamily('keyboard');
  }

  /** Langue du document ; le seul texte du HUD : le nom du bouton du son (lecteurs d'écran). */
  setText({ hud }: GameText, locale: Locale): void {
    document.documentElement.lang = locale;
    this.root.querySelector('.hud-sound')?.setAttribute('aria-label', hud.sound);
  }

  /** La racine du HUD : les commandes au doigt s'y posent, sous ses états (`TouchHud`). */
  get element(): HTMLElement {
    return this.root;
  }

  /**
   * Symboles et couleurs des boutons (addendum 0.2 §6) : ceux de la manette de J1, ou les
   * touches du clavier tant que J1 n'en a pas (le panneau des touches reste alors affiché).
   * `bindings` : la table de J1, touches choisies par le parent comprises (§7).
   */
  setPadFamily(family: GlyphFamily, bindings?: BindingSet): void {
    const set = bindings ?? (family === 'keyboard' ? P1_KEYBOARD : P1_PAD);
    // Chaque état est noté, même quand un autre a déjà changé.
    let fresh = this.changed('padFamily', family);
    fresh = this.changed('padBindings', set) || fresh;
    fresh = this.changed('keyLabels', keyLabelsVersion()) || fresh;
    if (!fresh) return;
    const glyphs = hudGlyphs(family, set);
    const places = hudPlaces(family, set);
    this.root.dataset.pad = family;
    for (const position of FACE_POSITIONS) {
      const glyph = glyphs.face[position];
      const id = position.toLowerCase();
      this.root.style.setProperty(`--pad-${id}`, glyph.color);
      this.root.style.setProperty(`--pad-${id}-ink`, glyph.ink);
      for (const el of this.root.querySelectorAll<HTMLElement>(`[data-position="${position}"]`)) {
        drawGlyph(el, glyph);
      }
      // La pastille de l'action va sur son bouton : le losange reste celui de la manette.
      const button = this.root.querySelector<HTMLElement>(`.hud-button-${id}`);
      if (button) button.style.gridArea = places[position].toLowerCase();
    }
    const hat = this.root.querySelector<HTMLElement>('.hud-dpad');
    if (hat) drawGlyph(hat, glyphs.hat);
    const menu = this.root.querySelector<HTMLElement>('.pastille-menu');
    if (!menu) return;
    const album = menuGlyph(family, set);
    drawGlyph(menu, album);
    menu.style.setProperty('--c', album.color);
  }

  setNotch(notch: Notch): void {
    if (!this.changed('notch', notch)) return;
    for (const [n, el] of this.notchEls) el.classList.toggle('active', n === notch);
    this.root.classList.toggle('reversing', notch === -1);
  }

  /** Fin de session : écran calme (voile du soir), le gros A pour rejouer. */
  setSessionOver(on: boolean): void {
    this.root.classList.toggle('session-over', on);
  }

  setStartVisible(visible: boolean): void {
    if (this.changed('start', visible)) this.root.classList.toggle('show-start', visible);
  }

  setRemindersVisible(visible: boolean): void {
    if (this.changed('reminders', visible)) this.root.classList.toggle('show-reminders', visible);
  }

  /** Fait clignoter la flèche verte du A (heurtoir : « on repart en avant ? »). */
  setAccelerateHint(on: boolean): void {
    if (this.changed('hintA', on)) this.buttonA.classList.toggle('hint', on);
  }

  setControllerLost(lost: boolean): void {
    if (this.changed('padLost', lost)) this.root.classList.toggle('pad-lost', lost);
  }

  /** Bulle d'aiguillage (GDD §5.4) : deux grosses flèches aux couleurs des branches. */
  showJunction(
    branches: Readonly<Record<JunctionSide, JunctionArrow>>,
    selected: JunctionSide,
  ): void {
    for (const el of this.root.querySelectorAll<HTMLElement>('.junction-arrow')) {
      const b = branches[el.dataset.side as JunctionSide];
      el.style.setProperty('--branch', b.color);
      const icon = el.querySelector('.junction-icon');
      if (icon) icon.textContent = b.icon;
    }
    this.root.classList.remove('junction-locked');
    this.root.classList.add('show-junction');
    this.selectJunction(selected);
  }

  selectJunction(side: JunctionSide): void {
    for (const el of this.root.querySelectorAll<HTMLElement>('.junction-arrow')) {
      el.classList.toggle('selected', el.dataset.side === side);
    }
  }

  lockJunction(side: JunctionSide): void {
    this.selectJunction(side);
    this.root.classList.add('junction-locked');
  }

  hideJunction(): void {
    this.root.classList.remove('show-junction', 'junction-locked', 'help-left', 'help-right');
  }

  /**
   * Le copilote a choisi la branche (GDD §11) : une petite main d'aide la montre, 2,5 s.
   */
  helpJunction(side: JunctionSide): void {
    if (this.helpTimer) clearTimeout(this.helpTimer);
    this.root.classList.remove('help-left', 'help-right');
    this.root.classList.add(`help-${side}`);
    this.helpTimer = setTimeout(() => {
      this.root.classList.remove('help-left', 'help-right');
      this.helpTimer = null;
    }, 2500);
  }

  /** Icône de la vue choisie, pendant 1,5 s. */
  showCamera(mode: CameraMode): void {
    const el = this.root.querySelector<HTMLElement>('.hud-camera');
    if (!el) return;
    el.textContent = CAMERA_ICON[mode];
    el.dataset.mode = mode;
    this.root.classList.add('show-camera');
    if (this.cameraTimer) clearTimeout(this.cameraTimer);
    this.cameraTimer = setTimeout(() => {
      this.root.classList.remove('show-camera');
      this.cameraTimer = null;
    }, CAMERA_ICON_MS);
  }

  /** Grand chiffre (« Trois wagons ! »), sur une pastille de la couleur du wagon. */
  showCount(count: number, color: string): void {
    const el = this.root.querySelector<HTMLElement>('.hud-count');
    if (!el) return;
    el.textContent = String(count);
    el.style.setProperty('--count', color);
    // Relance l'animation même si le chiffre précédent est encore affiché.
    this.root.classList.remove('show-count');
    void el.offsetWidth;
    this.root.classList.add('show-count');
    if (this.countTimer) clearTimeout(this.countTimer);
    this.countTimer = setTimeout(() => {
      this.root.classList.remove('show-count');
      this.countTimer = null;
    }, COUNT_MS);
  }

  /** GDD §9 : nombre de wagons du train (haut droite), « 🚃 × 5 ». */
  setWagonCount(count: number): void {
    if (!this.changed('wagons', count)) return;
    const el = this.root.querySelector('.hud-wagons-n');
    if (el) el.textContent = `× ${count}`;
  }

  /**
   * Album de lettres (GDD §9, haut gauche) : les cases du prénom, grises tant qu'elles ne sont
   * pas trouvées, puis de couleur ; une fois le prénom complet, le reste de l'alphabet en
   * petit dessous. Reconstruit seulement quand l'album change.
   */
  setAlbum(album: AlbumView): void {
    const { nameSlots: name, nameFilled: filled, restSlots: rest } = album;
    const restBits = rest.map((l) => (album.restFilled(l) ? 1 : 0)).join('');
    const key = `${name.join('')}|${filled}|${rest.join('')}|${restBits}`;
    if (!this.changed('album', key)) return;
    const showRest = filled >= name.length;
    fillRow(this.root.querySelector('.album-name'), name, (i) => i < filled);
    fillRow(this.root.querySelector('.album-rest'), showRest ? rest : [], (i) =>
      album.restFilled(rest[i] as string),
    );
    this.root.classList.toggle('album-rest-open', showRest);
  }

  /**
   * La lettre du ballon vole de (sx, sy) (0 à 1 dans l'écran) jusqu'à sa case de l'album, qui
   * ne se colore qu'à son arrivée. Sans case (albums complets) : elle va vers l'album.
   */
  flyLetter(
    letter: string,
    sx: number,
    sy: number,
    target: { readonly album: 'name' | 'rest'; readonly slot: number } | null,
    onLand?: () => void,
  ): void {
    const row = this.root.querySelector(target?.album === 'rest' ? '.album-rest' : '.album-name');
    const slot = target ? (row?.children[target.slot] as HTMLElement | undefined) : undefined;
    const goal = (slot ?? this.root.querySelector('.hud-album'))?.getBoundingClientRect();
    if (!goal) return;
    slot?.classList.add('awaiting');
    const fly = document.createElement('div');
    fly.className = 'album-fly';
    fly.textContent = letter;
    this.root.appendChild(fly);
    const box = this.root.getBoundingClientRect();
    const from = { x: sx * box.width, y: sy * box.height };
    const dx = goal.left - box.left + goal.width / 2 - from.x;
    const dy = goal.top - box.top + goal.height / 2 - from.y;
    fly.style.left = `${from.x}px`;
    fly.style.top = `${from.y}px`;
    const done = (): void => {
      if (!fly.isConnected) return;
      fly.remove();
      onLand?.();
      if (!slot) return;
      slot.classList.remove('awaiting');
      slot.classList.add('landed');
    };
    if (typeof fly.animate !== 'function') {
      done();
      return;
    }
    const anim = fly.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.4)', offset: 0 },
        { transform: 'translate(-50%, -50%) scale(1.6)', offset: 0.25 },
        {
          transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.6)`,
          offset: 1,
        },
      ],
      { duration: FLY_MS, easing: 'cubic-bezier(0.45, 0, 0.3, 1)', fill: 'forwards' },
    );
    anim.onfinish = done;
    anim.oncancel = done;
  }

  /** Indice d'une gare (plan M5.3) : le B rouge pulse à l'approche. */
  setBrakeHint(on: boolean): void {
    if (this.changed('hintB', on)) this.buttonB.classList.toggle('hint', on);
  }

  /** Au dépôt : pas de crans de vitesse ; les rappels des boutons restent visibles. */
  setDepot(open: boolean): void {
    if (this.changed('depot', open)) this.root.classList.toggle('in-depot', open);
  }

  /**
   * Album d'autocollants ouvert au dépôt (addendum 0.3 §7) : seuls restent B et Y (le panneau
   * stop : on referme) et la touche de l'album ; A et X ne font rien.
   */
  setDepotAlbum(open: boolean): void {
    if (this.changed('depotAlbum', open)) this.root.classList.toggle('album-open', open);
  }

  /**
   * Chapeaux débloqués, à l'étape loco du dépôt : la croix ↑/↓ et un chapeau, à gauche des
   * boutons (comme sur la manette). `invite` : il pulse tant qu'il n'y a pas de chapeau.
   */
  setHatHint(hint: 'off' | 'on' | 'invite'): void {
    if (!this.changed('hatHint', hint)) return;
    this.root.classList.toggle('show-hat', hint !== 'off');
    this.root.classList.toggle('invite-hat', hint === 'invite');
  }

  /** Icône du X : le canard si c'est lui qu'on entendra (sinon le sifflet). */
  setWhistleIcon(variant: 'normal' | 'duck'): void {
    if (this.changed('whistleIcon', variant))
      this.root.classList.toggle('whistle-duck', variant === 'duck');
  }

  /** Fondu plein écran (passage dépôt ↔ voie). */
  setFaded(faded: boolean): void {
    if (this.changed('faded', faded)) this.root.classList.toggle('faded', faded);
  }

  setSoundLocked(locked: boolean): void {
    if (this.changed('soundLocked', locked)) this.root.classList.toggle('sound-locked', locked);
  }

  dispose(): void {
    if (this.cameraTimer) clearTimeout(this.cameraTimer);
    if (this.countTimer) clearTimeout(this.countTimer);
    if (this.helpTimer) clearTimeout(this.helpTimer);
    this.root.remove();
  }

  private changed(key: string, value: unknown): boolean {
    if (this.state.get(key) === value) return false;
    this.state.set(key, value);
    return true;
  }
}

/** Une rangée de cases de l'album : une lettre par case, colorée si elle est trouvée. */
function fillRow(
  el: Element | null,
  letters: readonly string[],
  filled: (i: number) => boolean,
): void {
  if (!el) return;
  el.innerHTML = letters
    .map((l, i) => {
      const color = SLOT_COLORS[i % SLOT_COLORS.length] as string;
      const cls = filled(i) ? 'album-slot filled' : 'album-slot';
      return `<span class="${cls}" style="--slot: ${color}">${l}</span>`;
    })
    .join('');
}
