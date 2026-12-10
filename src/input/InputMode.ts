import type { ControlsSetting } from '../save/schema';

/** Commandes du moment : au doigt (`touch`) ou à la manette et au clavier (`classic`). */
export type ControlMode = 'touch' | 'classic';

/** La requête qui reconnaît une tablette ou un téléphone (addendum 0.8 §1, « Détection »). */
const TOUCH_SCREEN_QUERY = '(pointer: coarse) and (hover: none)';

/** Écran tactile sans survol : un PC à écran tactile garde sa souris, il n'en est pas. */
export function isTouchScreen(matchMedia: (query: string) => { matches: boolean }): boolean {
  return matchMedia(TOUCH_SCREEN_QUERY).matches;
}

/**
 * Mode d'entrée (addendum 0.8 §1, §3), logique pure : en `auto`, tactile au départ sur un
 * écran tactile, puis la dernière entrée gagne (un toucher : tactile ; la manette ou le clavier :
 * classique) ; `touch` et `classic` sont imposés par le parent (ou `?controls=`).
 */
export class InputMode {
  private last: ControlMode;

  constructor(
    private setting: ControlsSetting,
    touchScreen: boolean,
  ) {
    this.last = touchScreen ? 'touch' : 'classic';
  }

  get current(): ControlMode {
    return this.setting === 'auto' ? this.last : this.setting;
  }

  /** Réglage du parent. */
  set(setting: ControlsSetting): void {
    this.setting = setting;
  }

  /** Une entrée de ce genre vient d'arriver. */
  note(kind: ControlMode): void {
    this.last = kind;
  }
}

/**
 * Personne ne peut conduire, le train ralentit jusqu'à l'arrêt : la manette de J1 est perdue
 * (classique), ou l'appareil est tenu en portrait (tactile, addendum 0.8 §3).
 */
export function driverAway(
  mode: ControlMode,
  state: { readonly padLost: boolean; readonly portrait: boolean },
): boolean {
  return mode === 'touch' ? state.portrait : state.padLost;
}
