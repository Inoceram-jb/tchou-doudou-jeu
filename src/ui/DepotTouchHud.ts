import type { ScreenPoint } from '../depot/DepotController';
import type { LetterRow } from '../depot/DepotLogic';
import type { ShelfReserve } from '../depot/depotLayout';
import { BASE_COLORS, PALETTE, type BaseColor } from '../models/palette';
import { LetterRowView } from './LetterRowView';
import './touchDepot.css';

/** Ce que montrent les commandes du dépôt au doigt, à chaque image (`PlayerControls`). */
export interface DepotTouchState {
  /** Couleur du dernier wagon (son pot est entouré) ; `null` : pots cachés. */
  readonly paint: BaseColor | null;
  /** Rangée des lettres sous les pots (dernier wagon à lettres) ; `null` : cachée. */
  readonly letters: LetterRow | null;
  /** Main d'aide, sur une case de l'étagère ; `null` : cachée. */
  readonly hand: ScreenPoint | null;
}

/** Écart entre l'étagère et les boutons, ou le bord (px). */
const SHELF_GAP_PX = 8;
/** Au doigt, l'étagère grandit jusqu'à ×1,2 (des wagons plus faciles à toucher). */
const SHELF_MAX_SCALE = 1.2;

/** En % de l'écran, arrondi (le DOM ne change que si la main bouge vraiment). */
const pct = (p: ScreenPoint): { x: number; y: number } => ({
  x: Math.round((p.x + 1) * 100) / 2,
  y: Math.round((1 - p.y) * 100) / 2,
});

/**
 * Commandes du dépôt au doigt (addendum 0.8 C, maquette validée) : les six pots de peinture en
 * haut (`data-pick="paint:<couleur>"`, lus par `TouchSource`), qui repeignent le dernier wagon, la
 * rangée des lettres dessous (0.9 D1, `LetterRowView`), et la main 👆 qui montre l'étagère la
 * première fois (sans flèche jusqu'au train : elle faisait croire à un glissé). Les boutons de la
 * manette et l'album se règlent en CSS (`touchDepot.css`).
 */
export class DepotTouchHud {
  private readonly pots: HTMLElement;
  private readonly letters = new LetterRowView();
  private readonly hand: HTMLElement;
  private paint: BaseColor | null = null;
  private handKey = '';

  constructor(hudRoot: HTMLElement) {
    this.pots = document.createElement('div');
    this.pots.className = 'touch-pots';
    this.pots.dataset.testid = 'touch-pots';
    this.pots.innerHTML = BASE_COLORS.map(
      (c) =>
        `<div class="pastille touch-pot" data-pick="paint:${c}" data-color="${c}" style="--c: ${PALETTE[c]}"></div>`,
    ).join('');
    this.hand = document.createElement('div');
    this.hand.className = 'touch-shelf-hand';
    this.hand.dataset.testid = 'touch-shelf-hand';
    this.hand.innerHTML = '<span class="touch-shelf-finger emoji">👆</span>';
    hudRoot.append(this.pots, this.letters.el, this.hand);
  }

  update(s: DepotTouchState): void {
    if (s.paint !== this.paint) {
      this.paint = s.paint;
      this.pots.classList.toggle('on', s.paint !== null);
      for (const pot of this.pots.children) {
        pot.classList.toggle('on', (pot as HTMLElement).dataset.color === s.paint);
      }
    }
    this.letters.update(s.letters);
    const at = s.hand && pct(s.hand);
    const key = at ? `${at.x},${at.y}` : '';
    if (key === this.handKey) return;
    this.handKey = key;
    this.hand.classList.toggle('on', key !== '');
    if (!at) return;
    this.hand.style.setProperty('--hx', `${at.x}%`);
    this.hand.style.setProperty('--hy', `${at.y}%`);
  }

  /**
   * Place de l'étagère au doigt, mesurée sur l'écran : du bord gauche (zone sûre, celle du coin
   * du parent) jusqu'au bouton jaune « partir ». `null` : rien à mesurer (album ouvert).
   */
  shelfReserve(): ShelfReserve | null {
    const doc = this.pots.ownerDocument;
    const width = doc.documentElement.clientWidth;
    const leave = doc.querySelector('.in-depot .hud-button-y')?.getBoundingClientRect();
    if (!leave || leave.width === 0 || width === 0) return null;
    const corner = doc.querySelector('.touch-corner')?.getBoundingClientRect();
    return {
      left: ((corner?.left ?? 0) + SHELF_GAP_PX) / width,
      right: (width - leave.left + SHELF_GAP_PX) / width,
      maxScale: SHELF_MAX_SCALE,
    };
  }

  dispose(): void {
    this.pots.remove();
    this.letters.dispose();
    this.hand.remove();
  }
}
