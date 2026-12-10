import type { GameText } from '../i18n/game';
import type { Action } from '../input/actions';
import { bindableActions, KEYBOARD_DEFAULTS, PAD_DEFAULTS } from '../input/bindingConfig';
import type { BindingSet } from '../input/bindings';
import { GLYPH_CHOICES, type GlyphChoice } from '../input/bindingSettings';
import { learnKeyLabel } from '../input/keyLabels';
import type { PadFamily } from '../input/padProfiles';
import { controlGlyph, type ButtonGlyph } from './buttonGlyphs';
import { ICONS } from './Hud';
import './bindingsPanel.css';

/** La manette dont le panneau montre les touches. */
export interface BindingsPad {
  /** Clé de ses réglages (`padKey`). */
  readonly key: string;
  /** Nom donné par le navigateur. */
  readonly name: string;
  /** Famille détectée (`padProfiles`) et symboles choisis par le parent. */
  readonly detected: PadFamily;
  readonly glyphs: GlyphChoice;
  /** Symboles affichés (ceux de l'enfant). */
  readonly family: PadFamily;
  readonly set: BindingSet;
}

/** Ce que le panneau des touches lit et règle dans le jeu (`bindingsHost`). */
export interface BindingsHost {
  keyboard(): BindingSet;
  /** La manette de J1, sinon la première branchée (hors copilote) ; `null` : aucune. */
  pad(): BindingsPad | null;
  setKey(action: Action, code: string): void;
  setPadControl(key: string, action: Action, control: string): void;
  setGlyphs(key: string, choice: GlyphChoice): void;
  /** Toutes les touches et tous les symboles reviennent par défaut. */
  reset(): void;
  /** Prochain appui de manette : `onPress` dit s'il le prend (sinon on continue d'écouter). */
  capturePad(onPress: (key: string, control: string) => boolean): void;
  cancelCapture(): void;
}

const emoji = (e: string) => `<span class="emoji">${e}</span>`;
/** Les actions qui ont un nom dans le catalogue : celles du panneau. */
type RowAction = Action & keyof GameText['bindings']['actions'];
const ROWS: readonly { readonly action: RowAction; readonly icon: string }[] = [
  { action: 'ACCELERATE', icon: ICONS.arrow },
  { action: 'BRAKE', icon: ICONS.stop },
  { action: 'WHISTLE', icon: ICONS.whistle },
  { action: 'CAMERA', icon: ICONS.camera },
  { action: 'JUNCTION_LEFT', icon: ICONS.left },
  { action: 'JUNCTION_RIGHT', icon: ICONS.right },
  { action: 'DEPOT', icon: emoji('🏠') },
  { action: 'LIGHTS_ON', icon: emoji('💡') },
  { action: 'LIGHTS_OFF', icon: emoji('🌙') },
  { action: 'LIGHTS_TOGGLE', icon: emoji('💡') },
];
const ON_KEYBOARD: ReadonlySet<Action> = new Set(bindableActions(KEYBOARD_DEFAULTS));
const ON_PAD: ReadonlySet<Action> = new Set(bindableActions(PAD_DEFAULTS));

/** Noms des familles ; les manettes sans marque ont le leur dans le catalogue. */
const BRANDS = {
  xbox: { name: 'Xbox', glyphs: 'Xbox : A B X Y' },
  playstation: { name: 'PlayStation', glyphs: 'PlayStation : ✕ ○ □ △' },
  nintendo: { name: 'Nintendo', glyphs: 'Nintendo : B A Y X' },
} as const;
function choiceLabel(choice: GlyphChoice, detected: PadFamily, t: GameText['bindings']): string {
  const look = (family: PadFamily) =>
    family === 'generic' ? { name: t.neutral, glyphs: t.neutralGlyphs } : BRANDS[family];
  return choice === 'auto' ? t.glyphsAuto(look(detected).name) : look(choice).glyphs;
}

/** Pendant qu'il est ouvert, le panneau suit la manette qu'on branche (ms). */
const REFRESH_MS = 500;

const controlOf = (set: BindingSet, action: Action): string | undefined =>
  set.bindings.find((b) => b.action === action)?.control;

/**
 * Le panneau des touches (addendum 0.2 §7), dans le menu parent : chaque action de J1, son
 * icône, sa touche au clavier et son bouton sur la manette (symboles de l'enfant, C1b). « Changer »
 * puis le prochain appui, manette ou clavier ; en cas de conflit, les deux actions échangent leurs
 * touches. Échap annule la capture (puis ferme le panneau) ; Ctrl+P ferme le menu. Le menu parent
 * le parcourt à la manette comme ses réglages (il prend leur place).
 */
export class BindingsPanel {
  private readonly root: HTMLDivElement;
  private readonly status: HTMLElement;
  private readonly padName: HTMLElement;
  private readonly glyphRow: HTMLElement;
  private readonly glyphSelect: HTMLSelectElement;
  private openValue = false;
  private readonly text: GameText['bindings'];
  private capturing: RowAction | null = null;
  private padSignature = '';
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    container: HTMLElement,
    private readonly host: BindingsHost,
    { bindings: t, common }: GameText,
    private readonly closed: () => void,
  ) {
    this.text = t;
    this.root = document.createElement('div');
    this.root.className = 'parent-card bindings-card';
    this.root.dataset.testid = 'bindings-panel';
    this.root.innerHTML = `
      <h2>${t.heading}</h2>
      <p class="parent-help">${t.help}</p>
      <p class="bindings-pad" data-testid="bindings-pad"></p>
      <table class="bindings-table">
        <thead><tr><th>${t.columns.action}</th><th>${t.columns.keyboard}</th><th>${t.columns.pad}</th><th></th></tr></thead>
        <tbody>${ROWS.map(
          (r) => `<tr data-row="${r.action}">
            <td><span class="bindings-icon">${r.icon}</span>${t.actions[r.action]}</td>
            <td class="bindings-cell" data-testid="bind-key-${r.action}"></td>
            <td class="bindings-cell" data-testid="bind-pad-${r.action}"></td>
            <td><button type="button" class="parent-secondary" data-bind="${r.action}" data-testid="bind-${r.action}">${t.change}</button></td>
          </tr>`,
        ).join('')}</tbody>
      </table>
      <p class="bindings-status" data-testid="bindings-status" aria-live="polite"></p>
      <label class="parent-row" data-row="glyphs">
        <span>${t.glyphs}</span>
        <select data-testid="bindings-glyphs"></select>
      </label>
      <div class="parent-actions">
        <button type="button" class="parent-secondary" data-action="defaults" data-testid="bindings-reset">${t.defaults}</button>
        <button type="button" class="parent-ok" data-action="back" data-testid="bindings-back">${common.back}</button>
      </div>
      <p class="parent-hint">${t.reserved}</p>`;
    container.appendChild(this.root);
    this.status = this.root.querySelector('[data-testid="bindings-status"]') as HTMLElement;
    this.padName = this.root.querySelector('[data-testid="bindings-pad"]') as HTMLElement;
    this.glyphRow = this.root.querySelector('[data-row="glyphs"]') as HTMLElement;
    this.glyphSelect = this.root.querySelector('select') as HTMLSelectElement;
    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('keydown', this.onKeyDown);
    this.glyphSelect.addEventListener('change', this.onGlyphs);
  }

  get open(): boolean {
    return this.openValue;
  }

  show(): void {
    if (this.openValue) return;
    this.openValue = true;
    this.root.classList.add('open');
    this.status.textContent = '';
    this.render();
    this.timer = setInterval(this.onTick, REFRESH_MS);
  }

  close(): void {
    if (!this.openValue) return;
    this.stopCapture();
    this.openValue = false;
    this.root.classList.remove('open');
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.closed();
  }

  private render(): void {
    const keyboard = this.host.keyboard();
    const pad = this.host.pad();
    this.padSignature = signature(pad);
    this.padName.textContent = pad ? this.text.pad(pad.name) : this.text.noPad;
    for (const { action } of ROWS) {
      const key = ON_KEYBOARD.has(action) ? controlOf(keyboard, action) : undefined;
      this.cell(`bind-key-${action}`, key === undefined ? null : controlGlyph('keyboard', key));
      const control = pad && ON_PAD.has(action) ? controlOf(pad.set, action) : undefined;
      this.cell(`bind-pad-${action}`, pad && control ? controlGlyph(pad.family, control) : null);
      const row = this.root.querySelector(`[data-row="${action}"]`);
      row?.classList.toggle('capturing', this.capturing === action);
      const button = row?.querySelector('button');
      const { press, change } = this.text;
      if (button) button.textContent = this.capturing === action ? press : change;
    }
    this.glyphRow.hidden = pad === null;
    if (pad) {
      this.glyphSelect.innerHTML = GLYPH_CHOICES.map(
        (c) => `<option value="${c}">${choiceLabel(c, pad.detected, this.text)}</option>`,
      ).join('');
      this.glyphSelect.value = pad.glyphs;
    }
  }

  private cell(testid: string, glyph: ButtonGlyph | null): void {
    const el = this.root.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
    if (!el) return;
    el.innerHTML = glyph ? glyphHtml(glyph, testid.startsWith('bind-key')) : '—';
  }

  private startCapture(action: RowAction): void {
    this.stopCapture();
    this.capturing = action;
    this.say(this.text.listening(this.text.actions[action]));
    window.addEventListener('keydown', this.onCaptureKey, true);
    this.host.capturePad((key, control) => this.takePad(key, control));
    this.render();
  }

  private stopCapture(): void {
    if (this.capturing === null) return;
    this.capturing = null;
    window.removeEventListener('keydown', this.onCaptureKey, true);
    this.host.cancelCapture();
  }

  private takePad(key: string, control: string): boolean {
    const action = this.capturing;
    if (action === null) return false;
    if (!ON_PAD.has(action)) {
      this.say(this.text.padLights);
      return false;
    }
    if (!PAD_DEFAULTS.accepts(control)) {
      this.say(this.text.padReserved);
      return false;
    }
    const before = this.host.pad();
    this.host.setPadControl(key, action, control);
    this.done(action, before?.set, this.host.pad()?.set);
    return true;
  }

  private readonly onCaptureKey = (e: KeyboardEvent): void => {
    // Ctrl+P ferme le menu ; les autres raccourcis restent au navigateur.
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    e.stopPropagation();
    const action = this.capturing;
    if (e.repeat || action === null) return;
    if (e.key === 'Escape') {
      this.stopCapture();
      this.say('');
      this.render();
    } else if (!ON_KEYBOARD.has(action)) {
      this.say(this.text.keyLights);
    } else if (!KEYBOARD_DEFAULTS.accepts(e.code)) {
      this.say(this.text.keyReserved);
    } else {
      learnKeyLabel(e.code, e.key);
      const before = this.host.keyboard();
      this.host.setKey(action, e.code);
      this.done(action, before, this.host.keyboard());
    }
  };

  /** Capture réussie : ce qui a changé, dont l'action qui a pris l'ancienne touche. */
  private done(
    action: RowAction,
    before: BindingSet | undefined,
    after: BindingSet | undefined,
  ): void {
    this.stopCapture();
    const swapped = ROWS.find(
      (r) =>
        r.action !== action &&
        before &&
        after &&
        controlOf(before, r.action) !== controlOf(after, r.action),
    );
    const { actions } = this.text;
    this.say(
      swapped ? this.text.swapped(actions[swapped.action], actions[action]) : this.text.done,
    );
    this.render();
  }

  private say(text: string): void {
    this.status.textContent = text;
  }

  private readonly onClick = (e: Event): void => {
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    const action = button?.dataset.bind as RowAction | undefined;
    if (action) {
      if (this.capturing === action) {
        this.stopCapture();
        this.say('');
        this.render();
      } else this.startCapture(action);
      return;
    }
    switch (button?.dataset.action) {
      case 'defaults':
        this.stopCapture();
        this.host.reset();
        this.say(this.text.restored);
        this.render();
        break;
      case 'back':
        this.close();
        break;
    }
  };

  private readonly onGlyphs = (): void => {
    const pad = this.host.pad();
    const choice = this.glyphSelect.value as GlyphChoice;
    if (!pad || !GLYPH_CHOICES.includes(choice)) return;
    this.host.setGlyphs(pad.key, choice);
    this.render();
  };

  /** Échap (hors capture) ferme le panneau, pas le menu. */
  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    this.close();
  };

  private readonly onTick = (): void => {
    if (signature(this.host.pad()) !== this.padSignature) this.render();
  };
}

const signature = (pad: BindingsPad | null): string =>
  pad ? `${pad.key}|${pad.family}|${pad.glyphs}` : '';

const escapeAttr = (s: string): string => s.replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`);

function glyphHtml(glyph: ButtonGlyph, key: boolean): string {
  const cls = `bindings-glyph${key ? ' key' : ''}${glyph.wide ? ' wide' : ''}`;
  return `<span class="${cls}" data-symbol="${escapeAttr(glyph.symbol)}" style="--c: ${glyph.color}">${glyph.html}</span>`;
}
