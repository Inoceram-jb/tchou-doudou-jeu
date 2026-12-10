/**
 * Vocabulaire des actions (GDD §3) : le jeu ne connaît que des actions, jamais des touches.
 * Une action = un bouton. Le sens des flèches peut dépendre du contexte (ex. au dépôt).
 */
export const ACTIONS = [
  'ACCELERATE',
  'BRAKE',
  'WHISTLE',
  'CAMERA',
  'JUNCTION_LEFT',
  'JUNCTION_RIGHT',
  'DEPOT',
  'LIGHTS_ON',
  'LIGHTS_OFF',
  'LIGHTS_TOGGLE',
  'PARENT_MENU',
  // Copilote (J2, GDD §11) : le magicien du monde. Correspondances dans `copilot/CopilotActions`.
  'COPILOT_BALLOON',
  'COPILOT_HERD',
  'COPILOT_RAINBOW',
  'COPILOT_PARTY',
  'COPILOT_WHERE',
  'COPILOT_COUNT',
  'COPILOT_LETTER',
  'COPILOT_TIME',
  // Photo-souvenir (addendum 0.2 §8).
  'COPILOT_PHOTO',
] as const;

export type Action = (typeof ACTIONS)[number];

/** J1 = l'enfant ; J2 = le copilote (M6). */
export type Slot = 'P1' | 'P2';

/** `press` = nouvel appui ; `repeat` = bouton maintenu (A/B : un cran toutes les 0,6 s). */
export type ActionPhase = 'press' | 'repeat';

/** `touch` : le doigt, toujours à J1 (addendum 0.8). */
export type DeviceId = 'keyboard' | 'numpad' | 'mouse' | 'touch' | `pad${number}`;

export interface ActionEvent {
  readonly action: Action;
  readonly phase: ActionPhase;
  readonly slot: Slot;
  readonly device: DeviceId;
  readonly timeMs: number;
}
