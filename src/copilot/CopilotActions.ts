import type { Action } from '../input/actions';
import type { Binding, BindingSet } from '../input/bindings';
import type { PadControl } from '../input/PadReader';

/** Actions du copilote (GDD §11) : papa est le magicien du monde, et il prend les photos. */
export type CopilotAction = Extract<Action, `COPILOT_${string}`>;

/** La magie, dans le monde (`CopilotMagic`) ; la photo-souvenir est à part (`photo/`). */
export type MagicAction = Exclude<CopilotAction, 'COPILOT_PHOTO'>;

export const COPILOT_ACTIONS: readonly CopilotAction[] = [
  'COPILOT_BALLOON',
  'COPILOT_HERD',
  'COPILOT_RAINBOW',
  'COPILOT_PARTY',
  'COPILOT_WHERE',
  'COPILOT_COUNT',
  'COPILOT_LETTER',
  'COPILOT_TIME',
  'COPILOT_PHOTO',
];

export interface CopilotActionInfo {
  /** Bouton de la manette 2. */
  readonly pad: PadControl;
  /** Touche du pavé numérique (`KeyboardEvent.code`). */
  readonly key: string;
  /** Recharge (s) : GDD §11, 5 à 10 s pour ne pas saturer l'écran ; 3 s pour la photo. */
  readonly cooldown: number;
  /** Icône du HUD copilote (de jour). */
  readonly icon: string;
  /** Icône de nuit, si elle change (feux d'artifice, soleil). */
  readonly nightIcon?: string;
}

/**
 * Correspondances du GDD §11 (données). Au clavier, le copilote a le pavé numérique, de 1 à 9
 * dans l'ordre du HUD (recette M6 : un clavier, deux joueurs ; l'enfant garde les flèches et
 * la gauche du clavier). La photo (addendum 0.2 §8) : Select (View sur Xbox), que toutes les
 * manettes ont ; une manette façon Super Nintendo n'a pas de gâchettes (13 novembre 2026).
 */
export const COPILOT_INFO: Readonly<Record<CopilotAction, CopilotActionInfo>> = {
  COPILOT_BALLOON: { pad: 'DPAD_UP', key: 'Numpad1', cooldown: 8, icon: '🎈' },
  COPILOT_HERD: { pad: 'DPAD_RIGHT', key: 'Numpad2', cooldown: 10, icon: '🐄' },
  COPILOT_RAINBOW: { pad: 'DPAD_DOWN', key: 'Numpad3', cooldown: 10, icon: '🌈' },
  COPILOT_PARTY: { pad: 'DPAD_LEFT', key: 'Numpad4', cooldown: 5, icon: '🎉', nightIcon: '🎆' },
  COPILOT_WHERE: { pad: 'A', key: 'Numpad5', cooldown: 10, icon: '🏠' },
  COPILOT_COUNT: { pad: 'B', key: 'Numpad6', cooldown: 10, icon: '🔢' },
  COPILOT_LETTER: { pad: 'X', key: 'Numpad7', cooldown: 6, icon: '🔤' },
  COPILOT_TIME: { pad: 'Y', key: 'Numpad8', cooldown: 10, icon: '🌙', nightIcon: '☀️' },
  COPILOT_PHOTO: { pad: 'VIEW', key: 'Numpad9', cooldown: 3, icon: '📷' },
};

const actionBindings = (control: (info: CopilotActionInfo) => string): Binding[] =>
  COPILOT_ACTIONS.map((action) => ({ control: control(COPILOT_INFO[action]), action }));

/**
 * Select sert aussi au menu parent (Select + Start 3 s) : la photo part quand on le relâche, et
 * seulement si Start n'a pas été enfoncé entre-temps.
 */
const padBinding = (b: Binding): Binding =>
  b.control === 'VIEW' ? { ...b, onRelease: true, unlessDown: 'MENU' } : b;

/**
 * Manette du copilote : croix, A/B/X/Y, Select pour la photo, LB/RB pour l'aiguillage ; menu
 * parent (View + Menu).
 */
export const P2_PAD: BindingSet = {
  bindings: [
    ...actionBindings((i) => i.pad).map(padBinding),
    { control: 'LB', action: 'JUNCTION_LEFT' },
    { control: 'RB', action: 'JUNCTION_RIGHT' },
  ],
  chords: [{ controls: ['VIEW', 'MENU'], holdMs: 3000, action: 'PARENT_MENU' }],
};

/**
 * Pavé numérique du copilote : 1 à 9 pour ses actions, 0 et le point (bas du pavé, à gauche et
 * à droite) pour l'aiguillage. Le menu parent (Ctrl+P) est au clavier de J1.
 */
export const P2_NUMPAD: BindingSet = {
  bindings: [
    ...actionBindings((i) => i.key),
    { control: 'Numpad0', action: 'JUNCTION_LEFT' },
    { control: 'NumpadDecimal', action: 'JUNCTION_RIGHT' },
  ],
  chords: [],
};

const P2_PAD_CONTROLS: ReadonlySet<string> = new Set([
  ...P2_PAD.bindings.map((b) => b.control),
  'VIEW',
  'MENU',
]);

/** Une manette devient copilote en touchant l'un de ses boutons (gâchettes et sticks ignorés). */
export function claimsPlayer2(down: ReadonlySet<string>): boolean {
  for (const control of down) if (P2_PAD_CONTROLS.has(control)) return true;
  return false;
}

/** Libellé d'une touche du pavé pour le HUD du copilote : le chiffre gravé dessus. */
export function keyLabel(code: string): string {
  return /^Numpad(\d)$/.exec(code)?.[1] ?? code;
}

/** Recharge de chaque action (temps en secondes, horloge fournie). */
export class CopilotCooldowns {
  private readonly usedAt = new Map<CopilotAction, number>();

  ready(action: CopilotAction, now: number): boolean {
    return this.progress(action, now) >= 1;
  }

  use(action: CopilotAction, now: number): void {
    this.usedAt.set(action, now);
  }

  /** 0 juste après usage, 1 quand l'action est rechargée. */
  progress(action: CopilotAction, now: number): number {
    const used = this.usedAt.get(action);
    if (used === undefined) return 1;
    return Math.min(1, Math.max(0, (now - used) / COPILOT_INFO[action].cooldown));
  }
}
