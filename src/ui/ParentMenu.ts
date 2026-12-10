import type { GameText } from '../i18n/game';
import type { GameLanguage } from '../i18n/game/GameLanguage';
import { isLocale, LOCALES, type Locale } from '../i18n/locale';
import type { Action } from '../input/actions';
import type { Phase } from '../sky/DayNightCycle';
import type { Persistence } from '../save/persistence';
import {
  AUTO_UNLOCKS,
  CONTROLS_SETTINGS,
  COPILOT_DEVICES,
  MAX_NAME_LENGTH,
  SESSION_MINUTES,
  TIME_MODES,
  type AutoUnlock,
  type ControlsSetting,
  type CopilotDevice,
  type SessionMinutes,
  type TimeMode,
  type Volumes,
} from '../save/schema';
import { padCommand } from './menuNav';
import './parentMenu.css';

const VOLUME_KEYS: readonly (keyof Volumes)[] = ['master', 'music', 'sfx', 'voice'];
/** Un cran de volume à la manette (en %). */
const VOLUME_STEP = 10;

/** Choix d'une liste : ses valeurs, dans l'ordre, et leur nom. */
const options = <T extends string | number>(values: readonly T[], label: (v: T) => string) =>
  values.map((v) => `<option value="${v}">${label(v)}</option>`).join('');

export interface TimeNow {
  readonly phase: Phase;
  readonly next: 'night' | 'morning' | null;
  readonly paused: boolean;
}

export interface ParentMenuHost {
  /** La langue de la partie : celle des textes du menu (addendum 1.0). */
  readonly language: GameLanguage;
  /** La langue choisie (`null` : celle de l'appareil) ; elle prend effet au dépôt. */
  locale(): Locale | null;
  setLocale(locale: Locale | null): void;
  /** Prénom actuel. */
  name(): string;
  /** Nouveau prénom validé, déjà nettoyé ; vide : sans prénom (addendum 0.9). */
  setName(name: string): void;
  volumes(): Volumes;
  setVolume(key: keyof Volumes, value: number): void;
  sessionMinutes(): SessionMinutes;
  setSessionMinutes(minutes: SessionMinutes): void;
  /** Après la session, le verrou se lève-t-il seul (addendum 0.1.1 §P3) ? */
  autoUnlock(): AutoUnlock;
  setAutoUnlock(mode: AutoUnlock): void;
  /** Périphérique du copilote (GDD §3.4, §11). */
  copilot(): CopilotDevice;
  setCopilot(device: CopilotDevice): void;
  /** Commandes de l'enfant (addendum 0.8 §1) : auto, au doigt, manette et clavier. */
  controls(): ControlsSetting;
  setControls(setting: ControlsSetting): void;
  /** La sauvegarde est-elle à l'abri du ménage du navigateur ? */
  storage(): Persistence;
  timeMode(): TimeMode;
  setTimeMode(mode: TimeMode): void;
  /** Heure du moment et ce que ferait « avancer l'heure » (`paused` : au dépôt, on ne la voit pas). */
  timeNow(): TimeNow;
  /**
   * « Avancer l'heure » : `animated` (le ciel change une fois le menu fermé), `jumped` (monde en
   * pause, c'est fait d'un coup) ou `refused`.
   */
  advanceTime(): 'animated' | 'jumped' | 'refused';
  /** Voie arc-en-ciel : `null` tant que la surprise n'est pas débloquée (ligne cachée). */
  rainbowTrack(): boolean | null;
  setRainbowTrack(on: boolean): void;
  showFps(): boolean;
  setShowFps(on: boolean): void;
  /** Efface la sauvegarde (après confirmation) : le jeu repart de zéro. */
  resetSave(): void;
  /**
   * Crée un sous-panneau, monté dans le menu : « Touches… » (touches de l'enfant), « Photos… »
   * (photos-souvenirs) ou « Album… » (autocollants) ; `closed` à sa fermeture.
   */
  createPanel(kind: MenuPanelKind, container: HTMLElement, closed: () => void): MenuPanel;
  /** Le menu se ferme. */
  closed(): void;
}

/** Les sous-panneaux : le bouton qui ouvre chacun porte son nom (`data-action`). */
export type MenuPanelKind = 'bindings' | 'photos' | 'album';

/** Sous-panneau du menu : il prend la place des réglages (et de leur parcours à la manette). */
export interface MenuPanel {
  readonly open: boolean;
  show(): void;
  close(): void;
}

/**
 * Menu parent (GDD §3.5) : caché pour l'enfant, ouvert par View + Menu 3 s ou Ctrl+P ; le
 * texte y est autorisé. Prénom, volumes (général, musique, effets, voix), minuteur de session,
 * copilote, heure du jour, voie arc-en-ciel (une fois débloquée), FPS, réinitialisation avec
 * confirmation. Chaque réglage s'applique tout de suite, sauf le prénom (« Valider »).
 * Clavier et souris : contrôles natifs, Échap ferme. Manette : `navigate` (croix ↑/↓ pour
 * choisir, ←/→ pour changer, A pour valider, B pour fermer). Le jeu est en pause.
 */
export class ParentMenu {
  private readonly root: HTMLDivElement;
  private readonly card: HTMLFormElement;
  private readonly input: HTMLInputElement;
  private readonly volumeInputs = new Map<keyof Volumes, HTMLInputElement>();
  private readonly timerSelect: HTMLSelectElement;
  private readonly autoUnlockSelect: HTMLSelectElement;
  private readonly copilotSelect: HTMLSelectElement;
  private readonly controlsSelect: HTMLSelectElement;
  private readonly localeSelect: HTMLSelectElement;
  private readonly text: GameText['menu'];
  /** Chaque sous-panneau est créé à sa première ouverture, puis gardé. */
  private readonly panels: Partial<Record<MenuPanelKind, MenuPanel>> = {};
  private readonly storageHelp: HTMLElement;
  private readonly timeSelect: HTMLSelectElement;
  private readonly timeNow: HTMLElement;
  private readonly advanceButton: HTMLButtonElement;
  private readonly timeHelp: HTMLElement;
  private readonly rainbowRow: HTMLElement;
  private readonly rainbowBox: HTMLInputElement;
  private readonly fpsBox: HTMLInputElement;
  private readonly confirmRow: HTMLElement;
  private openValue = false;
  private panel: MenuPanel | null = null;
  private panelKind: MenuPanelKind = 'bindings';
  /** Manette : rang du réglage choisi parmi les contrôles visibles. */
  private focusIndex = 0;

  constructor(
    parent: HTMLElement,
    private readonly host: ParentMenuHost,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'parent-menu';
    this.root.dataset.testid = 'parent-menu';
    const { menu: t, common } = host.language.text;
    this.text = t;
    this.root.innerHTML = `
      <form class="parent-card" novalidate>
        <h2>${t.heading}</h2>
        <div class="parent-col">
        <label class="parent-field">
          <span>${t.name}</span>
          <input name="name" type="text" maxlength="${MAX_NAME_LENGTH}" autocomplete="off" spellcheck="false" data-testid="parent-name" />
        </label>
        <p class="parent-help">${t.nameHelp}</p>
        <fieldset class="parent-group">
          <legend>${t.volumes}</legend>
          ${VOLUME_KEYS.map(
            (k) => `<label class="parent-row">
              <span>${t.volume[k]}</span>
              <input type="range" min="0" max="100" step="5" data-volume="${k}" data-testid="parent-volume-${k}" />
              <output></output>
            </label>`,
          ).join('')}
        </fieldset>
        <label class="parent-row">
          <span>${t.language}</span>
          <select data-testid="parent-locale">
            ${options(['auto', ...LOCALES], (l) => t.languages[l])}
          </select>
        </label>
        <p class="parent-help">${t.languageHelp}</p>
        <label class="parent-row">
          <span>${t.controls}</span>
          <select data-testid="parent-controls">
            ${options(CONTROLS_SETTINGS, (c) => t.control[c])}
          </select>
        </label>
        <p class="parent-help">${t.controlsHelp}</p>
        <div class="parent-row" data-row="bindings">
          <span>${t.bindings}</span>
          <button type="button" class="parent-secondary" data-action="bindings" data-testid="parent-bindings">${t.bindingsButton}</button>
        </div>
        <div class="parent-row">
          <span>${t.photos}</span>
          <button type="button" class="parent-secondary" data-action="photos" data-testid="parent-photos">${t.photosButton}</button>
        </div>
        <div class="parent-row">
          <span>${t.album}</span>
          <button type="button" class="parent-secondary" data-action="album" data-testid="parent-album">${t.albumButton}</button>
        </div>
        </div>
        <div class="parent-col">
        <label class="parent-row">
          <span>${t.timer}</span>
          <select data-testid="parent-timer">
            ${options(SESSION_MINUTES, (m) => (m === 0 ? t.timerOff : t.minutes(m)))}
          </select>
        </label>
        <label class="parent-row">
          <span>${t.autoUnlock}</span>
          <select data-testid="parent-auto-unlock">
            ${options(AUTO_UNLOCKS, (m) => t.unlock[m])}
          </select>
        </label>
        <p class="parent-help">${t.sessionHelp}</p>
        <label class="parent-row">
          <span>${t.copilot}</span>
          <select name="copilot" data-testid="parent-copilot">
            ${options(COPILOT_DEVICES, (d) => t.copilotDevice[d])}
          </select>
        </label>
        <p class="parent-help">${t.copilotHelp}</p>
        <label class="parent-row">
          <span>${t.time}</span>
          <select data-testid="parent-time">
            ${options(TIME_MODES, (m) => t.timeMode[m])}
          </select>
        </label>
        <div class="parent-row">
          <span data-testid="parent-time-now"></span>
          <button type="button" class="parent-secondary" data-action="advance" data-testid="parent-advance"></button>
        </div>
        <p class="parent-help" data-testid="parent-time-help"></p>
        <label class="parent-row parent-check" data-row="rainbow">
          <span>${t.rainbow}</span>
          <input type="checkbox" data-testid="parent-rainbow" />
        </label>
        <label class="parent-row parent-check">
          <span>${t.fps}</span>
          <input type="checkbox" data-testid="parent-fps" />
        </label>
        <p class="parent-help" data-testid="parent-storage"></p>
        <div class="parent-row parent-row-end">
          <button type="button" class="parent-danger" data-action="reset" data-testid="parent-reset">${t.reset}</button>
        </div>
        <div class="parent-confirm" data-testid="parent-confirm">
          <p>${t.resetAsk}</p>
          <div class="parent-actions">
            <button type="button" class="parent-cancel" data-action="keep" data-testid="parent-reset-no">${t.resetNo}</button>
            <button type="button" class="parent-danger-strong" data-action="erase" data-testid="parent-reset-yes">${t.resetYes}</button>
          </div>
        </div>
        </div>
        <div class="parent-actions">
          <button type="button" class="parent-cancel" data-action="close" data-testid="parent-close">${common.close}</button>
          <button type="submit" class="parent-ok" data-testid="parent-ok">${common.ok}</button>
        </div>
        <p class="parent-hint">${t.help}</p>
      </form>`;
    parent.appendChild(this.root);
    const q = <T extends Element>(sel: string): T => this.root.querySelector(sel) as T;
    this.card = q<HTMLFormElement>('form');
    this.input = q<HTMLInputElement>('[data-testid="parent-name"]');
    for (const el of this.root.querySelectorAll<HTMLInputElement>('[data-volume]')) {
      this.volumeInputs.set(el.dataset.volume as keyof Volumes, el);
    }
    this.timerSelect = q<HTMLSelectElement>('[data-testid="parent-timer"]');
    this.autoUnlockSelect = q<HTMLSelectElement>('[data-testid="parent-auto-unlock"]');
    this.copilotSelect = q<HTMLSelectElement>('[data-testid="parent-copilot"]');
    this.controlsSelect = q<HTMLSelectElement>('[data-testid="parent-controls"]');
    this.localeSelect = q<HTMLSelectElement>('[data-testid="parent-locale"]');
    this.storageHelp = q<HTMLElement>('[data-testid="parent-storage"]');
    this.timeSelect = q<HTMLSelectElement>('[data-testid="parent-time"]');
    this.timeNow = q<HTMLElement>('[data-testid="parent-time-now"]');
    this.advanceButton = q<HTMLButtonElement>('[data-testid="parent-advance"]');
    this.timeHelp = q<HTMLElement>('[data-testid="parent-time-help"]');
    this.rainbowRow = q<HTMLElement>('[data-row="rainbow"]');
    this.rainbowBox = q<HTMLInputElement>('[data-testid="parent-rainbow"]');
    this.fpsBox = q<HTMLInputElement>('[data-testid="parent-fps"]');
    this.confirmRow = q<HTMLElement>('[data-testid="parent-confirm"]');

    this.card.addEventListener('submit', this.onSubmit);
    this.card.addEventListener('click', this.onClick);
    this.card.addEventListener('input', this.onInput);
    this.card.addEventListener('change', this.onChange);
    this.root.addEventListener('keydown', this.onKeyDown);
  }

  get open(): boolean {
    return this.openValue;
  }

  /** `byPad` : ouvert à la manette (le premier volume est choisi, pas le prénom). */
  toggle(byPad = false): void {
    if (this.openValue) this.close();
    else this.show(byPad);
  }

  /**
   * `byTouch` : ouvert au doigt, rien ne prend le focus (recette 0.8 : le prénom ouvrait le
   * clavier du système, qui couvrait le menu d'un téléphone).
   */
  show(byPad = false, byTouch = false): void {
    if (this.openValue) return;
    this.openValue = true;
    this.refresh();
    this.root.classList.add('open');
    this.confirm(false);
    if (byPad) {
      this.focusIndex = 1;
      this.applyPadFocus();
    } else if (!byTouch) {
      this.input.focus();
      this.input.select();
    }
  }

  close(): void {
    if (!this.openValue) return;
    this.panel?.close();
    this.openValue = false;
    this.root.classList.remove('open');
    this.clearPadFocus();
    if (this.root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.host.closed();
  }

  /** Manette : une action de jeu reçue pendant que le menu est ouvert. */
  navigate(action: Action): void {
    if (!this.openValue) return;
    const controls = this.controls();
    const cmd = padCommand(action, this.focusIndex, controls.length);
    if (!cmd) return;
    if ('close' in cmd) {
      if (this.panel?.open) this.panel.close();
      else if (this.confirmRow.classList.contains('open')) this.confirm(false);
      else this.close();
      return;
    }
    if ('focus' in cmd) {
      this.focusIndex = cmd.focus;
      this.applyPadFocus();
      return;
    }
    const el = controls[this.focusIndex];
    if (!el) return;
    if ('adjust' in cmd) this.adjust(el, cmd.adjust);
    else this.activate(el);
  }

  dispose(): void {
    this.root.removeEventListener('keydown', this.onKeyDown);
    this.root.remove();
  }

  /** Valeurs actuelles dans les contrôles (à l'ouverture). */
  private refresh(): void {
    this.input.value = this.host.name();
    const volumes = this.host.volumes();
    for (const [key, el] of this.volumeInputs) {
      el.value = String(Math.round(volumes[key] * 100));
      this.showVolume(el);
    }
    this.timerSelect.value = String(this.host.sessionMinutes());
    this.autoUnlockSelect.value = this.host.autoUnlock();
    this.copilotSelect.value = this.host.copilot();
    this.controlsSelect.value = this.host.controls();
    this.localeSelect.value = this.host.locale() ?? 'auto';
    this.storageHelp.textContent = this.text.storage[this.host.storage()];
    this.timeSelect.value = this.host.timeMode();
    this.refreshTime();
    const rainbow = this.host.rainbowTrack();
    this.rainbowRow.hidden = rainbow === null;
    this.rainbowBox.checked = rainbow === true;
    this.fpsBox.checked = this.host.showFps();
  }

  /** Heure du moment, et ce que fait le bouton (grisé s'il ne peut rien faire, avec la raison). */
  private refreshTime(): void {
    const { phase, next, paused } = this.host.timeNow();
    const t = this.text;
    this.timeNow.textContent = t.now(t.phase[phase]);
    const toMorning = next === 'morning' || (next === null && phase === 'night');
    this.advanceButton.textContent = toMorning ? t.toMorning : t.toNight;
    this.advanceButton.disabled = next === null;
    this.timeHelp.textContent =
      this.host.timeMode() !== 'cycle'
        ? t.timeFixed(t.timeMode[this.host.timeMode()])
        : next === null
          ? t.timeBusy
          : paused
            ? t.timeAtDepot
            : t.timeOnTrack;
  }

  /** Contrôles visibles et actifs, dans l'ordre (navigation à la manette ; liens « Télécharger »). */
  private controls(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>('input, select, button, a[href]')].filter(
      (el) => el.offsetParent !== null && !(el as HTMLButtonElement).disabled,
    );
  }

  private applyPadFocus(): void {
    const controls = this.controls();
    this.focusIndex = Math.max(0, Math.min(this.focusIndex, controls.length - 1));
    this.clearPadFocus();
    const el = controls[this.focusIndex];
    if (!el) return;
    el.classList.add('pad-focus');
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest' });
  }

  private clearPadFocus(): void {
    for (const el of this.root.querySelectorAll('.pad-focus')) el.classList.remove('pad-focus');
  }

  /** ←/→ à la manette sur le réglage choisi. */
  private adjust(el: HTMLElement, delta: -1 | 1): void {
    if (el instanceof HTMLInputElement && el.type === 'range') {
      el.value = String(Number(el.value) + delta * VOLUME_STEP);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (el instanceof HTMLSelectElement) {
      const n = el.options.length;
      el.selectedIndex = (el.selectedIndex + delta + n) % n;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (el instanceof HTMLInputElement && el.type === 'checkbox') {
      this.activate(el);
    }
  }

  /** A à la manette : bouton pressé, case cochée ou décochée, liste qui avance. */
  private activate(el: HTMLElement): void {
    if (el instanceof HTMLInputElement && el.type === 'checkbox') {
      el.checked = !el.checked;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (el instanceof HTMLSelectElement) {
      this.adjust(el, 1);
    } else if (el instanceof HTMLButtonElement || el instanceof HTMLAnchorElement) {
      el.click();
    }
  }

  private showVolume(el: HTMLInputElement): void {
    const out = el.parentElement?.querySelector('output');
    if (out) out.textContent = this.text.percent(el.value);
  }

  /** Bloc de confirmation de la réinitialisation (« Non » est choisi d'abord). */
  private confirm(open: boolean): void {
    this.confirmRow.classList.toggle('open', open);
    if (!open) return;
    const keep = this.confirmRow.querySelector<HTMLElement>('[data-action="keep"]');
    if (!keep) return;
    this.focusIndex = this.controls().indexOf(keep);
    this.clearPadFocus();
    keep.classList.add('pad-focus');
    keep.focus({ preventScroll: true });
    keep.scrollIntoView({ block: 'nearest' });
  }

  private readonly onSubmit = (e: Event): void => {
    e.preventDefault();
    const name = this.input.value.trim().slice(0, MAX_NAME_LENGTH);
    if (name !== this.host.name()) this.host.setName(name);
    this.close();
  };

  private readonly onClick = (e: Event): void => {
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
    const action = button?.dataset.action;
    switch (action) {
      case 'close':
        this.close();
        break;
      case 'advance':
        // Sur la voie, on ferme pour voir le ciel changer ; au dépôt, le menu montre le résultat.
        if (this.host.advanceTime() === 'animated') this.close();
        else this.refreshTime();
        break;
      case 'reset':
        this.confirm(true);
        break;
      case 'keep':
        this.confirm(false);
        break;
      case 'erase':
        this.host.resetSave();
        break;
      case 'bindings':
      case 'photos':
      case 'album':
        this.panelKind = action;
        this.panel = this.panels[action] ??= this.host.createPanel(action, this.root, () =>
          this.panelClosed(),
        );
        this.panel.show();
        this.root.classList.add('show-panel');
        this.focusIndex = 0;
        this.applyPadFocus();
        break;
    }
  };

  /** Retour du panneau : les réglages reviennent, son bouton (« Touches… », « Photos… ») choisi. */
  private panelClosed(): void {
    this.root.classList.remove('show-panel');
    const button = this.root.querySelector<HTMLElement>(`[data-action="${this.panelKind}"]`);
    this.focusIndex = button ? this.controls().indexOf(button) : 0;
    if (this.openValue) this.applyPadFocus();
  }

  /** Curseurs de volume : appliqués en continu (on entend le changement). */
  private readonly onInput = (e: Event): void => {
    const el = e.target as HTMLInputElement;
    const key = el.dataset.volume as keyof Volumes | undefined;
    if (!key) return;
    this.showVolume(el);
    this.host.setVolume(key, Number(el.value) / 100);
  };

  private readonly onChange = (e: Event): void => {
    const el = e.target;
    if (el === this.timerSelect) {
      const m = Number(this.timerSelect.value) as SessionMinutes;
      if (SESSION_MINUTES.includes(m)) this.host.setSessionMinutes(m);
    } else if (el === this.autoUnlockSelect) {
      const m = this.autoUnlockSelect.value as AutoUnlock;
      if (AUTO_UNLOCKS.includes(m)) this.host.setAutoUnlock(m);
    } else if (el === this.copilotSelect) {
      const d = this.copilotSelect.value as CopilotDevice;
      if (COPILOT_DEVICES.includes(d) && d !== this.host.copilot()) this.host.setCopilot(d);
    } else if (el === this.localeSelect) {
      const l = this.localeSelect.value;
      this.host.setLocale(isLocale(l) ? l : null);
    } else if (el === this.controlsSelect) {
      const c = this.controlsSelect.value as ControlsSetting;
      if (CONTROLS_SETTINGS.includes(c)) this.host.setControls(c);
    } else if (el === this.timeSelect) {
      const m = this.timeSelect.value as TimeMode;
      if (TIME_MODES.includes(m)) this.host.setTimeMode(m);
      this.refreshTime();
    } else if (el === this.rainbowBox) {
      this.host.setRainbowTrack(this.rainbowBox.checked);
    } else if (el === this.fpsBox) {
      this.host.setShowFps(this.fpsBox.checked);
    }
  };

  /** Échap ferme (ou annule la confirmation) ; Ctrl+P ferme aussi, sans imprimer. */
  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const ctrlP = e.ctrlKey && e.code === 'KeyP';
    if (e.key !== 'Escape' && !ctrlP) return;
    e.preventDefault();
    // Le clavier du jeu ne doit pas recevoir ce Ctrl+P (il rouvrirait le menu).
    e.stopPropagation();
    if (!ctrlP && this.confirmRow.classList.contains('open')) this.confirm(false);
    else this.close();
  };
}
