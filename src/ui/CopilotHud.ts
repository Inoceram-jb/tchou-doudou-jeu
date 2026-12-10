import {
  COPILOT_ACTIONS,
  COPILOT_INFO,
  keyLabel,
  type CopilotAction,
} from '../copilot/CopilotActions';
import type { CopilotStatus } from '../copilot/CopilotController';
import type { PadFamily } from '../input/padProfiles';
import type { CopilotDevice } from '../save/schema';
import { drawGlyph, FACE_POSITIONS, glyphSet, VIEW_SVG, type FacePosition } from './buttonGlyphs';
import './copilotHud.css';

/** Flèches de la croix de la manette 2 (badge sombre). */
const DPAD_LABELS: Readonly<Record<string, string>> = {
  DPAD_UP: '↑',
  DPAD_RIGHT: '→',
  DPAD_DOWN: '↓',
  DPAD_LEFT: '←',
};

/**
 * Select (la photo), sans lettres (« SELECT », « View », « − » selon la manette) : les deux
 * petits boutons du centre, Select plein à gauche, Start en contour à droite.
 */

const isFace = (control: string): control is FacePosition =>
  (FACE_POSITIONS as readonly string[]).includes(control);

/**
 * Badge d'un bouton de la manette 2 : flèche de la croix, Select, ou symbole de sa famille
 * (pastille).
 */
function drawPadKey(el: HTMLElement, control: string, family: PadFamily): void {
  if (control === 'VIEW') {
    el.innerHTML = VIEW_SVG;
    return;
  }
  if (!isFace(control)) {
    el.textContent = DPAD_LABELS[control] ?? '';
    return;
  }
  const glyph = glyphSet(family).face[control];
  drawGlyph(el, glyph);
  el.style.setProperty('--glyph', glyph.color);
}

/** Paliers d'affichage de la recharge (on ne touche au DOM qu'au changement de palier). */
const STEPS = 40;

/** Au plus quelques appuis sur les pastilles en attente (un clic frénétique ne s'accumule pas). */
const MAX_PENDING = 4;

interface Slot {
  readonly el: HTMLElement;
  readonly icon: HTMLElement;
  readonly key: HTMLElement;
  step: number;
  available: boolean | null;
  iconText: string;
}

/**
 * HUD discret du copilote (GDD §11), pour le parent : dans un coin (bord droit), les icônes
 * de ses actions, la touche ou le bouton de chacune, et leur recharge. Masqué si le copilote
 * est désactivé ; estompé tant que sa manette n'est pas là. Aucune phrase : des icônes, des
 * chiffres et des lettres isolés (comme le HUD de l'enfant).
 */
export class CopilotHud {
  private readonly root: HTMLDivElement;
  private readonly slots = new Map<CopilotAction, Slot>();
  private device: CopilotDevice = 'off';
  private family: PadFamily = 'xbox';
  private present: boolean | null = null;
  private readonly pending: CopilotAction[] = [];

  /**
   * Pavé numérique + souris : un clic sur une pastille lance son action (portable sans pavé,
   * recette M6). Le CSS ne rend les pastilles cliquables que dans ce mode.
   */
  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 || this.device !== 'keyboard') return;
    const slot = (e.target as HTMLElement | null)?.closest<HTMLElement>('.copilot-slot');
    if (!slot) return;
    e.preventDefault();
    if (this.pending.length >= MAX_PENDING) this.pending.shift();
    this.pending.push(slot.dataset.action as CopilotAction);
  };

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'copilot-hud';
    this.root.dataset.testid = 'copilot-hud';
    this.root.innerHTML = `
      <div class="copilot-head"><span class="emoji">🪄</span><span class="copilot-pad emoji">🎮</span></div>
      ${COPILOT_ACTIONS.map(
        (a) => `<div class="copilot-slot" data-action="${a}">
          <span class="copilot-icon emoji">${COPILOT_INFO[a].icon}</span>
          <span class="copilot-key"></span>
        </div>`,
      ).join('')}`;
    parent.appendChild(this.root);
    this.root.addEventListener('pointerdown', this.onPointerDown);
    for (const el of this.root.querySelectorAll<HTMLElement>('.copilot-slot')) {
      this.slots.set(el.dataset.action as CopilotAction, {
        el,
        icon: el.querySelector('.copilot-icon') as HTMLElement,
        key: el.querySelector('.copilot-key') as HTMLElement,
        step: -1,
        available: null,
        iconText: '',
      });
    }
  }

  /** À chaque image ; `padFamily` : la manette du copilote (`null` tant qu'elle n'est pas là). */
  update(
    device: CopilotDevice,
    padFamily: PadFamily | null,
    present: boolean,
    statuses: readonly CopilotStatus[],
    night: boolean,
  ): void {
    // Sans manette du copilote encore, les symboles Xbox (ceux d'avant la 0.2).
    const family = padFamily ?? 'xbox';
    if (device !== this.device || family !== this.family) {
      this.device = device;
      this.family = family;
      this.root.classList.toggle('open', device !== 'off');
      this.root.dataset.device = device;
      // Bouton de la manette 2, ou chiffre du pavé numérique.
      for (const [action, slot] of this.slots) {
        const info = COPILOT_INFO[action];
        if (device === 'pad2') drawPadKey(slot.key, info.pad, family);
        else slot.key.textContent = keyLabel(info.key);
        slot.key.dataset.button = device === 'pad2' ? info.pad : 'key';
      }
    }
    if (device === 'off') return;
    if (present !== this.present) {
      this.present = present;
      this.root.classList.toggle('waiting', !present);
    }
    for (const s of statuses) {
      const slot = this.slots.get(s.action);
      if (!slot) continue;
      const step = Math.round(s.progress * STEPS);
      if (step !== slot.step) {
        slot.step = step;
        slot.el.style.setProperty('--p', String(step / STEPS));
        slot.el.classList.toggle('charging', step < STEPS);
      }
      if (s.available !== slot.available) {
        slot.available = s.available;
        slot.el.classList.toggle('unavailable', !s.available);
      }
      const info = COPILOT_INFO[s.action];
      const icon = night ? (info.nightIcon ?? info.icon) : info.icon;
      if (icon !== slot.iconText) {
        slot.iconText = icon;
        slot.icon.textContent = icon;
      }
    }
  }

  /** Pastilles cliquées depuis le dernier appel (le tableau est vidé). */
  take(out: CopilotAction[]): CopilotAction[] {
    out.length = 0;
    out.push(...this.pending);
    this.pending.length = 0;
    return out;
  }

  /** Retour d'un appui : petit bond si l'action a eu lieu, petite secousse sinon. */
  flash(action: CopilotAction, accepted: boolean): void {
    const el = this.slots.get(action)?.el;
    if (!el) return;
    const cls = accepted ? 'fired' : 'refused';
    el.classList.remove('fired', 'refused');
    // Relance l'animation CSS même si la classe était déjà là.
    void el.offsetWidth;
    el.classList.add(cls);
  }

  dispose(): void {
    this.root.removeEventListener('pointerdown', this.onPointerDown);
    this.root.remove();
  }
}
