import { nearestNotch } from '../input/NotchLever';
import type { Notch } from '../train/SpeedController';
import { ICONS } from './Hud';
import './touchHud.css';

/** Ce que montrent les commandes au doigt, à chaque image (`PlayerControls`). */
export interface TouchHudState {
  /** Mode tactile (classe `touch-mode` sur la racine). */
  readonly touch: boolean;
  /** Appareil tenu en portrait : le voile, le train s'arrête. */
  readonly portrait: boolean;
  /** Cran montré par le levier (celui que vise le doigt, sinon celui du train). */
  readonly notch: Notch;
  /** Le bouton du dépôt : à l'arrêt seulement, quand le dépôt peut s'ouvrir. */
  readonly depot: boolean;
  /** Phares allumés (l'ampoule brille). */
  readonly lights: boolean;
  /** La main 👆 montre le levier. */
  readonly hand: boolean;
}

/** Crans du levier, de haut en bas (le recul sous l'arrêt, addendum 0.8 §1). */
const LEVER_NOTCHES: readonly { notch: Notch; html: string }[] = [
  { notch: 3, html: '<span class="emoji">🐆</span>' },
  { notch: 2, html: '<span class="emoji">🐇</span>' },
  { notch: 1, html: '<span class="emoji">🐢</span>' },
  { notch: 0, html: ICONS.stop },
  { notch: -1, html: '<svg viewBox="0 0 24 24"><path d="M12 21l8-9h-5V3H9v9H4z"/></svg>' },
];

/**
 * Commandes au doigt (addendum 0.8 §1, §3, maquette du jalon B). La classe `touch-mode` sur la
 * racine rend touchables les boutons du HUD (`data-touch`, voir `P1_TOUCH`) et cache leurs
 * lettres ; sur la voie, le sifflet et la vue grossissent (`touchHud.css`). Ici : le levier à
 * 5 crans (glissé ou touché : `onAim`), les phares, le dépôt à l'arrêt, la main d'aide, le coin
 * du menu parent (maintenu 3 s) et, en portrait, le voile.
 */
export class TouchHud {
  private readonly els: HTMLElement[];
  private readonly lever: HTMLElement;
  private readonly cells = new Map<Notch, HTMLElement>();
  private readonly state = new Map<keyof TouchHudState, unknown>();

  constructor(
    private readonly root: HTMLElement,
    hudRoot: HTMLElement,
    private readonly onAim: (notch: Notch) => void,
    /** Écran tactile : le coin du menu parent reste là, même en commandes classiques. */
    touchScreen: boolean,
  ) {
    root.classList.toggle('touch-screen', touchScreen);
    const corner = element('touch-corner', 'T_CORNER');
    const veil = element('touch-portrait');
    veil.innerHTML = '<span class="touch-portrait-phone emoji">📱</span>';
    this.lever = element('touch-lever', 'T_LEVER');
    this.lever.innerHTML = `<div class="lever-groove"></div>
      ${LEVER_NOTCHES.map((n) => `<div class="lever-notch" data-notch="${n.notch}">${n.html}</div>`).join('')}
      <div class="lever-puck"></div>
      <div class="lever-trail"></div><div class="lever-hand emoji">👆</div>`;
    for (const cell of this.lever.querySelectorAll<HTMLElement>('.lever-notch')) {
      this.cells.set(Number(cell.dataset.notch) as Notch, cell);
    }
    const lights = element('touch-lights', 'T_LIGHTS');
    lights.innerHTML = '<span class="emoji">💡</span>';
    const depot = element('touch-depot', 'T_DEPOT');
    depot.innerHTML = '<span class="emoji">🏠</span>';
    root.append(corner, veil);
    hudRoot.append(this.lever, lights, depot);
    this.els = [corner, veil, this.lever, lights, depot];
    this.lever.addEventListener('pointerdown', this.onLeverDown);
    this.lever.addEventListener('pointermove', this.onLeverMove);
  }

  /** À chaque image : le DOM ne change qu'aux changements d'état. */
  update(s: TouchHudState): void {
    if (this.changed('touch', s.touch)) this.root.classList.toggle('touch-mode', s.touch);
    const veiled = s.touch && s.portrait;
    if (this.changed('portrait', veiled)) this.root.classList.toggle('touch-portrait-on', veiled);
    if (this.changed('notch', s.notch)) {
      this.lever.dataset.shown = String(s.notch);
      for (const [n, cell] of this.cells) cell.classList.toggle('on', n === s.notch);
    }
    if (this.changed('depot', s.depot)) this.root.classList.toggle('touch-depot-on', s.depot);
    if (this.changed('lights', s.lights)) this.root.classList.toggle('touch-lights-on', s.lights);
    if (this.changed('hand', s.hand)) this.root.classList.toggle('touch-hand-on', s.hand);
  }

  dispose(): void {
    this.lever.removeEventListener('pointerdown', this.onLeverDown);
    this.lever.removeEventListener('pointermove', this.onLeverMove);
    for (const el of this.els) el.remove();
    this.root.classList.remove(
      'touch-mode',
      'touch-screen',
      'touch-portrait-on',
      'touch-depot-on',
      'touch-lights-on',
      'touch-hand-on',
    );
  }

  /** Le doigt posé sur le levier le garde jusqu'à ce qu'il se lève : il peut glisser. */
  private readonly onLeverDown = (e: PointerEvent): void => {
    this.lever.setPointerCapture?.(e.pointerId);
    this.aimAt(e.clientY);
  };

  private readonly onLeverMove = (e: PointerEvent): void => {
    if (this.lever.hasPointerCapture?.(e.pointerId)) this.aimAt(e.clientY);
  };

  private aimAt(y: number): void {
    const centers = [...this.cells].map(([notch, cell]) => {
      const r = cell.getBoundingClientRect();
      return { notch, y: r.top + r.height / 2 };
    });
    this.onAim(nearestNotch(y, centers));
  }

  private changed<K extends keyof TouchHudState>(key: K, value: TouchHudState[K]): boolean {
    if (this.state.get(key) === value) return false;
    this.state.set(key, value);
    return true;
  }
}

function element(className: string, control?: string): HTMLElement {
  const el = document.createElement('div');
  el.className = className;
  el.dataset.testid = className;
  if (control) el.dataset.touch = control;
  return el;
}
