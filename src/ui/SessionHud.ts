import type { GameText } from '../i18n/game';
import { controlGlyph, drawGlyph } from './buttonGlyphs';
import './sessionHud.css';

/**
 * Grande personne qui fait coucou, dans une pastille crème (lisible sur toute scène) : le bras
 * droit, articulé à l'épaule, s'agite.
 */
const ADULT_SVG = `<svg viewBox="0 0 100 100" aria-hidden="true">
  <circle class="badge" cx="50" cy="50" r="47" />
  <g class="adult">
    <g class="adult-arm"><path class="limb" d="M59 41 L69 23" /><circle cx="70" cy="20" r="4.5" /></g>
    <path class="limb" d="M41 41 L33 59" />
    <circle cx="50" cy="25" r="8" />
    <path d="M42 36h16a3 3 0 0 1 3 3v24H39V39a3 3 0 0 1 3-3z" />
    <path class="limb" d="M45 62v22M55 62v22" />
  </g>
</svg>`;
/** En jeu (disque), écran calme de fin de session, ou verrouillé (grande personne). */
export type SessionHudView = 'play' | 'calm' | 'locked';
/** Le coucou dure ce temps (ms). */
const WAVE_MS = 3000;
/** Le disque n'est redessiné qu'à chaque demi-degré (aucun travail à chaque image). */
const DISC_STEPS = 720;

/**
 * Le HUD de la session (addendum 0.1.1 §P1, §P3) : un disque qui se vide façon Time Timer,
 * sans chiffres (haut droite, sous les wagons), qui pulse les 2 dernières minutes ; écran
 * verrouillé : une grande personne au-dessus du train endormi, qui fait coucou quand l'enfant
 * appuie (« Appelle un adulte ! »).
 */
export class SessionHud {
  private readonly root: HTMLDivElement;
  private readonly disc: HTMLElement;
  private discStep: number | null = -1;
  private warning = false;
  private view: SessionHudView = 'play';
  private parentHint = false;
  private waveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'session-hud';
    this.root.innerHTML = `
      <div class="session-disc" data-testid="session-disc"></div>
      <div class="session-adult" data-testid="session-adult">${ADULT_SVG}</div>
      <div class="menu-reminder" data-testid="parent-hint"></div>`;
    parent.appendChild(this.root);
    this.disc = this.root.querySelector('.session-disc') as HTMLElement;
  }

  /** Le rappel du menu parent, dans la langue de la partie. */
  setText({ hud: t }: GameText): void {
    const reminder = this.root.querySelector('.menu-reminder') as HTMLElement;
    reminder.innerHTML = `<span class="menu-reminder-classic">${t.hintKeyboard}<br />${t.or}
        <span class="menu-reminder-pad"></span><span class="menu-reminder-pad"></span> 3 s</span><span class="menu-reminder-touch">← ${t.hintTouch}</span>`;
    const [view, menu] = this.root.querySelectorAll<HTMLElement>('.menu-reminder-pad');
    if (view) drawGlyph(view, controlGlyph('xbox', 'VIEW'));
    if (menu) drawGlyph(menu, controlGlyph('xbox', 'MENU'));
  }

  /** Rappel « Ctrl + P » pour l'adulte (addendum 0.4.1 A3). */
  setParentHint(visible: boolean): void {
    if (visible === this.parentHint) return;
    this.parentHint = visible;
    this.root.classList.toggle('menu-reminder-on', visible);
  }

  /** Part du temps qui reste (0 à 1), `null` sans minuteur (disque masqué) ; il pulse à 2 min. */
  setDisc(left: number | null, warning: boolean): void {
    const step = left === null ? null : Math.round(left * DISC_STEPS);
    if (step !== this.discStep) {
      this.discStep = step;
      this.root.classList.toggle('has-disc', step !== null);
      this.disc.style.setProperty('--left', String((step ?? 0) / DISC_STEPS));
    }
    if (warning !== this.warning) {
      this.warning = warning;
      this.root.classList.toggle('warning', warning);
    }
  }

  /** Écran calme (fin de session) : le disque s'efface ; verrouillé : la grande personne. */
  setView(view: SessionHudView): void {
    if (view === this.view) return;
    this.view = view;
    this.root.classList.toggle('calm', view !== 'play');
    this.root.classList.toggle('locked', view === 'locked');
  }

  /** « Appelle un adulte ! » : la grande personne fait coucou. */
  wave(): void {
    if (this.waveTimer) clearTimeout(this.waveTimer);
    this.root.classList.add('waving');
    this.waveTimer = setTimeout(() => {
      this.root.classList.remove('waving');
      this.waveTimer = null;
    }, WAVE_MS);
  }

  dispose(): void {
    if (this.waveTimer) clearTimeout(this.waveTimer);
    this.root.remove();
  }
}
