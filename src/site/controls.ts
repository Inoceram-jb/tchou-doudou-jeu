import { COPILOT_ACTIONS, COPILOT_INFO } from '../copilot/CopilotActions';
import type { Action } from '../input/actions';
import type { SiteText } from '../i18n/site';
import { P1_KEYBOARD, P1_PAD, P1_TOUCH } from '../input/bindings';

type ControlsText = SiteText['controls'];

/**
 * Rappel des commandes de la page d'accueil (addendum 0.5 B2), tiré des tables du jeu : une
 * touche changée dans `bindings` change la page. Données pures ; le rendu est dans `sitePage`.
 */
export interface ControlRow {
  readonly label: string;
  readonly actions: readonly Action[];
  /** Contrôles de la manette (`PadReader`), dans l'ordre des tables. */
  readonly pad: readonly string[];
  /** Touches du clavier (`KeyboardEvent.code`). */
  readonly keys: readonly string[];
  /** Commandes de l'écran, au doigt (`TouchSource`, addendum 0.8). */
  readonly touch: readonly string[];
}

/** Lignes de l'enfant, dans l'ordre de la page ; une ligne regroupe des actions jumelles. */
const CHILD_ROWS: readonly {
  label: keyof ControlsText['rows'];
  actions: readonly Action[];
}[] = [
  { label: 'accelerate', actions: ['ACCELERATE'] },
  { label: 'brake', actions: ['BRAKE'] },
  { label: 'whistle', actions: ['WHISTLE'] },
  { label: 'camera', actions: ['CAMERA'] },
  { label: 'junction', actions: ['JUNCTION_LEFT', 'JUNCTION_RIGHT'] },
  { label: 'lights', actions: ['LIGHTS_ON', 'LIGHTS_OFF', 'LIGHTS_TOGGLE'] },
  { label: 'depot', actions: ['DEPOT'] },
];

/**
 * Écartés : doublons (la croix suffit, le stick fait pareil ; Entrée suffit) et le chapeau du
 * dépôt au doigt (`T_HAT`), qui n'allume pas les phares.
 */
const HIDDEN = new Set(['STICK_LEFT', 'STICK_RIGHT', 'NumpadEnter', 'T_HAT']);

const controlsFor = (
  bindings: readonly { control: string; action: Action }[],
  actions: readonly Action[],
): string[] =>
  bindings
    .filter((b) => actions.includes(b.action) && !HIDDEN.has(b.control))
    .map((b) => b.control);

export function childControls(t: ControlsText): ControlRow[] {
  return CHILD_ROWS.map(({ label, actions }) => ({
    label: t.rows[label],
    actions,
    pad: controlsFor(P1_PAD.bindings, actions),
    keys: controlsFor(P1_KEYBOARD.bindings, actions),
    touch: controlsFor(P1_TOUCH.bindings, actions),
  }));
}

export interface ParentControls {
  /** Au doigt : le coin de l'écran, tenu `touchHoldSeconds`. */
  readonly menu: {
    pad: readonly string[];
    holdSeconds: number;
    keys: readonly string[];
    touchHoldSeconds: number;
  };
  /** Copilote : bouton de la photo, et première et dernière touches du pavé (« 1 à 9 »). */
  readonly copilot: { photo: string; keys: readonly [string, string] };
}

export function parentControls(t: ControlsText): ParentControls {
  const chord = P1_PAD.chords.find((c) => c.action === 'PARENT_MENU');
  const corner = P1_TOUCH.chords.find((c) => c.action === 'PARENT_MENU');
  const shortcut = P1_KEYBOARD.bindings.find((b) => b.action === 'PARENT_MENU');
  const keys = COPILOT_ACTIONS.map((a) => keyName(COPILOT_INFO[a].key, t));
  return {
    menu: {
      pad: chord?.controls ?? [],
      holdSeconds: (chord?.holdMs ?? 0) / 1000,
      keys: (shortcut?.control ?? '').split('+').map((k) => keyName(k, t)),
      touchHoldSeconds: (corner?.holdMs ?? 0) / 1000,
    },
    copilot: {
      photo: COPILOT_INFO.COPILOT_PHOTO.pad,
      keys: [keys[0] ?? '', keys[keys.length - 1] ?? ''],
    },
  };
}

const ARROWS: Readonly<Record<string, string>> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};

/** Nom d'une touche pour un adulte : flèche, mot de sa langue, ou ce qui est gravé dessus. */
export function keyName(code: string, t: ControlsText): string {
  const words: Readonly<Record<string, string>> = t.keys;
  return ARROWS[code] ?? words[code] ?? code.replace(/^(Key|Digit|Numpad)/, '');
}

const PAD_LABELS: Readonly<Record<string, string>> = {
  DPAD_UP: '↑',
  DPAD_DOWN: '↓',
  DPAD_LEFT: '←',
  DPAD_RIGHT: '→',
  MENU: 'Menu',
  VIEW: 'View',
};

/** Libellé d'un contrôle de la manette : la lettre du bouton, la flèche de la croix, ou son nom. */
export function padLabel(control: string): string {
  return PAD_LABELS[control] ?? control;
}
