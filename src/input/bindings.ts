import type { Action } from './actions';

/**
 * Tables de correspondance contrôle → action (données, pas de logique).
 * Contrôles manette : noms de `PadReader`. Contrôles clavier : `KeyboardEvent.code`
 * (position physique, donc identique en AZERTY), plus `Ctrl+<code>` pour les raccourcis.
 */
export interface Binding {
  readonly control: string;
  readonly action: Action;
  /** L'action est ignorée si ce contrôle est déjà enfoncé (ex. Menu quand View est maintenu). */
  readonly unlessDown?: string;
  /**
   * Appui bref : l'action part au relâchement, sans répétition ; avec `unlessDown`, rien ne
   * part si ce contrôle a été enfoncé pendant l'appui (Select seul, pas Select + Start).
   */
  readonly onRelease?: boolean;
}

/** Accord maintenu : tous les contrôles enfoncés pendant `holdMs` déclenchent l'action, une fois. */
export interface HoldChord {
  readonly controls: readonly string[];
  readonly holdMs: number;
  readonly action: Action;
}

export interface BindingSet {
  readonly bindings: readonly Binding[];
  readonly chords: readonly HoldChord[];
}

/** Manette de l'enfant (GDD §3.1). LB, RB, LT, RT, stick droit et View seul sont ignorés. */
export const P1_PAD: BindingSet = {
  bindings: [
    { control: 'A', action: 'ACCELERATE' },
    { control: 'B', action: 'BRAKE' },
    { control: 'X', action: 'WHISTLE' },
    { control: 'Y', action: 'CAMERA' },
    { control: 'DPAD_LEFT', action: 'JUNCTION_LEFT' },
    { control: 'STICK_LEFT', action: 'JUNCTION_LEFT' },
    { control: 'DPAD_RIGHT', action: 'JUNCTION_RIGHT' },
    { control: 'STICK_RIGHT', action: 'JUNCTION_RIGHT' },
    { control: 'MENU', action: 'DEPOT', unlessDown: 'VIEW' },
    { control: 'DPAD_UP', action: 'LIGHTS_ON' },
    { control: 'DPAD_DOWN', action: 'LIGHTS_OFF' },
  ],
  // GDD §3.5 : menu parent = View + Menu maintenus 3 s.
  chords: [{ controls: ['VIEW', 'MENU'], holdMs: 3000, action: 'PARENT_MENU' }],
};

/**
 * Tant qu'aucune manette n'est J1, la première qui touche un **bouton de jeu** (A, B, X, Y,
 * croix, stick gauche, Menu) le devient, et cet appui compte (GDD §3.4, précisé en recette M3 :
 * l'écran titre est le dépôt, où l'on commence par faire tourner la rotonde). Les boutons
 * ignorés pour J1 (LB, RB, gâchettes, stick droit, View) ne réclament rien. `set` : la table de
 * cette manette, avec les choix du parent (addendum 0.2 §7).
 */
export function claimsPlayer1(down: ReadonlySet<string>, set: BindingSet = P1_PAD): boolean {
  for (const b of set.bindings) if (down.has(b.control)) return true;
  return false;
}

/** Clavier, joueur 1 de secours (GDD §3.2). */
export const P1_KEYBOARD: BindingSet = {
  bindings: [
    { control: 'ArrowUp', action: 'ACCELERATE' },
    { control: 'ArrowDown', action: 'BRAKE' },
    { control: 'ArrowLeft', action: 'JUNCTION_LEFT' },
    { control: 'ArrowRight', action: 'JUNCTION_RIGHT' },
    // WASD en second (addendum 1.0.2) : des positions, donc ZQSD sur un clavier français.
    { control: 'KeyW', action: 'ACCELERATE' },
    { control: 'KeyS', action: 'BRAKE' },
    { control: 'KeyA', action: 'JUNCTION_LEFT' },
    { control: 'KeyD', action: 'JUNCTION_RIGHT' },
    { control: 'Space', action: 'WHISTLE' },
    { control: 'KeyC', action: 'CAMERA' },
    { control: 'Enter', action: 'DEPOT' },
    { control: 'NumpadEnter', action: 'DEPOT' },
    { control: 'KeyH', action: 'LIGHTS_TOGGLE' },
    { control: 'Ctrl+KeyP', action: 'PARENT_MENU' },
  ],
  chords: [],
};

/**
 * Doigt, joueur 1 (addendum 0.8 §3) : contrôles virtuels posés sur les commandes de l'écran
 * (`data-touch`, lus par `TouchSource`). Le chapeau du dépôt est ↑ (chapeau suivant). Le coin
 * maintenu 3 s ouvre le menu parent, comme View + Menu.
 */
export const P1_TOUCH: BindingSet = {
  bindings: [
    { control: 'T_ACCELERATE', action: 'ACCELERATE' },
    { control: 'T_BRAKE', action: 'BRAKE' },
    { control: 'T_WHISTLE', action: 'WHISTLE' },
    { control: 'T_CAMERA', action: 'CAMERA' },
    { control: 'T_LEFT', action: 'JUNCTION_LEFT' },
    { control: 'T_RIGHT', action: 'JUNCTION_RIGHT' },
    { control: 'T_DEPOT', action: 'DEPOT' },
    { control: 'T_HAT', action: 'LIGHTS_ON' },
    { control: 'T_LIGHTS', action: 'LIGHTS_TOGGLE' },
  ],
  chords: [{ controls: ['T_CORNER'], holdMs: 3000, action: 'PARENT_MENU' }],
};

/**
 * Touche du pavé numérique (avec ou sans Ctrl). Un clavier, deux joueurs (recette M6) : avec
 * le copilote « pavé numérique + souris », le pavé est au parent, le reste du clavier à
 * l'enfant. `event.code` ne dépend pas du verrouillage numérique.
 */
export function isNumpadControl(control: string): boolean {
  return control.startsWith('Numpad') || control.startsWith('Ctrl+Numpad');
}

/** Répartit les touches enfoncées : `main` (J1) et `numpad` (copilote), vidés d'abord. */
export function splitNumpad(
  down: ReadonlySet<string>,
  main: Set<string>,
  numpad: Set<string>,
): void {
  main.clear();
  numpad.clear();
  for (const control of down) (isNumpadControl(control) ? numpad : main).add(control);
}

/** Touches que le clavier doit intercepter (preventDefault) pour ne pas faire défiler / imprimer. */
export const gameCodes = (set: BindingSet): ReadonlySet<string> =>
  new Set(set.bindings.map((b) => b.control.replace(/^Ctrl\+/, '')));
export const KEYBOARD_GAME_CODES = gameCodes(P1_KEYBOARD);

/** Actions répétées quand le bouton reste enfoncé (GDD §3.1 : un cran toutes les 0,6 s). */
export const REPEAT_MS: Partial<Record<Action, number>> = {
  ACCELERATE: 600,
  BRAKE: 600,
};

/**
 * Intervalle minimal entre deux actions acceptées, par joueur (GDD §2, §3.1, §6.2, §7).
 * Les systèmes peuvent ajouter leurs propres limites (ex. une seule réplique vocale à la fois).
 */
export const RATE_LIMIT_MS: Record<Action, number> = {
  ACCELERATE: 250,
  BRAKE: 250,
  WHISTLE: 800,
  CAMERA: 600,
  JUNCTION_LEFT: 150,
  JUNCTION_RIGHT: 150,
  DEPOT: 1000,
  LIGHTS_ON: 300,
  LIGHTS_OFF: 300,
  LIGHTS_TOGGLE: 300,
  PARENT_MENU: 1000,
  // Copilote : en plus, chaque action a sa recharge de 5 à 10 s (`CopilotCooldowns`).
  COPILOT_BALLOON: 300,
  COPILOT_HERD: 300,
  COPILOT_RAINBOW: 300,
  COPILOT_PARTY: 300,
  COPILOT_WHERE: 300,
  COPILOT_COUNT: 300,
  COPILOT_LETTER: 300,
  COPILOT_TIME: 300,
  COPILOT_PHOTO: 300,
};
