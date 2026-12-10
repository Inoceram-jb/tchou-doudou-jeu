import type { GameText } from '../i18n/game';
import type { Action } from '../input/actions';
import { ANSWER_DIGITS, DigitWheel, gatePadCommand, type AdditionGate } from './additionGate';
import { ParentMenu, type ParentMenuHost } from './ParentMenu';
import './parentGate.css';

/** Pendant l'attente, le décompte est rafraîchi à ce rythme (ms). */
const WAIT_TICK_MS = 250;
/** Pavé de chiffres au doigt : deux rangées de six (le dernier efface). */
const KEYS = ['1', '2', '3', '4', '5', 'back', '6', '7', '8', '9', '0'] as const;

/**
 * L'invite du parent (addendum 0.1.1 §P3) : une addition avant le menu parent, en tout temps ;
 * c'est aussi la seule façon de lever le verrou d'après la session. Clavier : le résultat puis
 * Entrée ; manette : une roue de chiffres (croix ↑/↓ le chiffre, ←/→ la position, A valide,
 * B ferme). Jamais de choix multiple. Ouverte, le monde est figé comme sous le menu.
 */
export class ParentGate {
  private readonly root: HTMLDivElement;
  // Posés par `language.follow`, dès le constructeur.
  private menu!: ParentMenu;
  private text!: GameText['gate'];
  private question!: HTMLElement;
  private input!: HTMLInputElement;
  private digits!: HTMLElement[];
  private message!: HTMLElement;
  private readonly wheel = new DigitWheel();
  private shown = false;
  private byPad = false;
  private byTouch = false;
  private waitTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    parent: HTMLElement,
    menuHost: ParentMenuHost,
    private readonly logic: AdditionGate,
    /** L'addition est juste : le verrou est levé (s'il y en avait un). */
    private readonly onSolved: () => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'parent-menu parent-gate';
    this.root.dataset.testid = 'parent-gate';
    parent.appendChild(this.root);
    menuHost.language.follow((text) => {
      // Nouvelle langue (tout est fermé) : le menu et l'invite sont refaits.
      this.menu?.dispose();
      this.menu = new ParentMenu(parent, menuHost);
      this.build(text);
    });
    this.root.addEventListener('submit', this.onSubmit);
    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('keydown', this.onKeyDown);
  }

  private build({ gate, common }: GameText): void {
    this.text = gate;
    this.root.innerHTML = `
      <form class="parent-card gate-card" novalidate>
        <h2>${gate.heading}</h2>
        <p class="gate-question" data-testid="gate-question"></p>
        <input class="gate-input" name="answer" type="text" inputmode="numeric" maxlength="${ANSWER_DIGITS}" autocomplete="off" aria-label="${gate.answer}" data-testid="gate-answer" />
        <div class="gate-wheel" data-testid="gate-wheel">${'<span class="gate-digit">0</span>'.repeat(ANSWER_DIGITS)}</div>
        <div class="gate-keys" data-testid="gate-keys">${KEYS.map((k) => `<button type="button" data-key="${k}"${k === 'back' ? ` aria-label="${gate.erase}"` : ''}>${k === 'back' ? '⌫' : k}</button>`).join('')}</div>
        <p class="gate-message" data-testid="gate-message" aria-live="polite"></p>
        <div class="parent-actions">
          <button type="button" class="parent-cancel" data-action="close" data-testid="gate-close">${common.close}</button>
          <button type="submit" class="parent-ok" data-testid="gate-ok">${common.ok}</button>
        </div>
        <p class="parent-hint">${gate.help}</p>
      </form>`;
    this.question = this.root.querySelector('.gate-question') as HTMLElement;
    this.input = this.root.querySelector('.gate-input') as HTMLInputElement;
    this.digits = [...this.root.querySelectorAll<HTMLElement>('.gate-digit')];
    this.message = this.root.querySelector('.gate-message') as HTMLElement;
  }

  /** L'invite ou le menu parent est ouvert : le monde est figé. */
  get open(): boolean {
    return this.shown || this.menu.open;
  }

  /**
   * View + Menu 3 s, Ctrl+P ou le coin 3 s au doigt : l'invite s'ouvre (ou ce qui est ouvert se
   * ferme). `byTouch` : le pavé de chiffres à l'écran (addendum 0.8 C).
   */
  toggle(byPad = false, byTouch = false): void {
    if (this.menu.open) this.menu.close();
    else if (this.shown) this.close();
    else this.show(byPad, byTouch);
  }

  /**
   * Manette : une action de jeu reçue pendant que l'invite ou le menu est ouvert. Ouverts au
   * clavier, la manette est ignorée jusqu'à la fermeture (addendum 0.4.1 A4).
   */
  navigate(action: Action): void {
    if (!this.byPad) return;
    if (this.menu.open) {
      this.menu.navigate(action);
      return;
    }
    const command = this.shown ? gatePadCommand(action) : null;
    if (!command) return;
    switch (command) {
      case 'up':
        this.wheel.up();
        break;
      case 'down':
        this.wheel.down();
        break;
      case 'left':
        this.wheel.left();
        break;
      case 'right':
        this.wheel.right();
        break;
      case 'submit':
        this.submit(this.wheel.value);
        return;
      case 'close':
        this.close();
        return;
    }
    this.renderWheel();
  }

  dispose(): void {
    this.stopWaitTimer();
    this.root.removeEventListener('keydown', this.onKeyDown);
    this.root.remove();
    this.menu.dispose();
  }

  private show(byPad: boolean, byTouch: boolean): void {
    this.shown = true;
    this.root.classList.add('open');
    this.setPad(byPad);
    // Au doigt : le champ montre le résultat tapé sur le pavé, sans ouvrir le clavier du système.
    this.byTouch = byTouch && !byPad;
    this.root.classList.toggle('by-touch', this.byTouch);
    this.input.readOnly = this.byTouch;
    this.message.textContent = '';
    this.refresh();
  }

  /** À la manette : la roue de chiffres ; au clavier : le champ. */
  private setPad(byPad: boolean): void {
    this.byPad = byPad;
    this.root.classList.toggle('by-pad', byPad);
    if (byPad && this.root.contains(document.activeElement)) {
      (document.activeElement as HTMLElement).blur();
    }
  }

  private close(): void {
    this.shown = false;
    this.root.classList.remove('open');
    this.stopWaitTimer();
    if (this.root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  }

  /** L'addition (ou l'attente après 3 erreurs), réponse effacée. */
  private refresh(): void {
    const waiting = this.logic.waitMs() > 0;
    this.root.classList.toggle('waiting', waiting);
    const { a, b } = this.logic.question;
    this.question.innerHTML = `<span data-testid="gate-a">${a}</span> + <span data-testid="gate-b">${b}</span> = ?`;
    this.input.value = '';
    this.input.disabled = waiting;
    this.wheel.reset();
    this.renderWheel();
    if (waiting) {
      this.showWait();
      this.waitTimer ??= setInterval(this.onWaitTick, WAIT_TICK_MS);
    } else if (!this.byPad && !this.byTouch) {
      this.input.focus();
    }
  }

  private submit(answer: number): void {
    switch (this.logic.submit(answer)) {
      case 'ok':
        this.close();
        this.onSolved();
        this.menu.show(this.byPad, this.byTouch);
        return;
      case 'wrong':
        this.message.textContent = this.text.wrong;
        break;
      case 'wait':
        break;
    }
    this.refresh();
  }

  private renderWheel(): void {
    this.digits.forEach((el, i) => {
      el.textContent = String(this.wheel.digits[i] ?? 0);
      el.classList.toggle('active', i === this.wheel.position);
    });
  }

  private showWait(): void {
    const s = Math.ceil(this.logic.waitMs() / 1000);
    this.message.textContent = this.text.wait(s);
  }

  private stopWaitTimer(): void {
    if (this.waitTimer) clearInterval(this.waitTimer);
    this.waitTimer = null;
  }

  private readonly onWaitTick = (): void => {
    if (this.logic.waitMs() > 0) {
      this.showWait();
      return;
    }
    this.stopWaitTimer();
    this.message.textContent = '';
    this.refresh();
  };

  private readonly onSubmit = (e: Event): void => {
    e.preventDefault();
    const text = this.input.value.trim();
    if (!/^\d+$/.test(text)) {
      this.input.focus();
      return;
    }
    this.submit(Number(text));
  };

  private readonly onClick = (e: Event): void => {
    const target = e.target as HTMLElement;
    const key = target.closest<HTMLButtonElement>('button[data-key]')?.dataset.key;
    if (key) {
      const text = this.input.value;
      if (key === 'back') this.input.value = text.slice(0, -1);
      else if (text.length < ANSWER_DIGITS) this.input.value = text + key;
      return;
    }
    const button = target.closest<HTMLButtonElement>('button[data-action]');
    if (button?.dataset.action === 'close') this.close();
  };

  /** Échap ou Ctrl+P ferment, sans imprimer ni rouvrir l'invite par le clavier du jeu. */
  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const ctrlP = e.ctrlKey && e.code === 'KeyP';
    if (e.key !== 'Escape' && !ctrlP) return;
    e.preventDefault();
    e.stopPropagation();
    this.close();
  };
}
