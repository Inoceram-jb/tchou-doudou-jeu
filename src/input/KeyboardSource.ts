import { isNumpadControl, KEYBOARD_GAME_CODES } from './bindings';
import { learnKeyLabel, loadKeyboardLayout } from './keyLabels';

/**
 * Clavier (navigateur). Fournit à chaque pas logique l'ensemble des touches enfoncées,
 * par position physique (`event.code`). Un appui très bref (entre deux pas) reste visible
 * pendant un pas. Les touches du jeu et du pavé numérique (copilote) sont interceptées (pas de
 * défilement, pas d'impression avec Ctrl+P). La répétition automatique de l'OS est ignorée :
 * le jeu gère la sienne.
 */
export class KeyboardSource {
  /** Touches du jeu interceptées : celles de J1, avec les choix du parent (`InputSystem`). */
  gameCodes: ReadonlySet<string> = KEYBOARD_GAME_CODES;
  private readonly held = new Set<string>();
  private readonly tapped = new Set<string>();
  private readonly snapshotSet = new Set<string>();

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    // Champ de texte, ou contrôle du parent activé : la touche est à la page, pas au jeu.
    if (isTextField(e.target) || activatesParentControl(e)) return;
    const control = e.ctrlKey ? `Ctrl+${e.code}` : e.code;
    if (
      this.gameCodes.has(e.code) ||
      isNumpadControl(e.code) ||
      control === 'Ctrl+KeyP' ||
      e.code === 'Backquote'
    ) {
      e.preventDefault();
    }
    if (e.repeat) return;
    learnKeyLabel(e.code, e.key);
    this.held.add(control);
    this.tapped.add(control);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
    this.held.delete(`Ctrl+${e.code}`);
  };

  private readonly onBlur = (): void => {
    this.held.clear();
  };

  constructor(private readonly target: Window = window) {
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('blur', this.onBlur);
    loadKeyboardLayout();
  }

  /** Touches enfoncées depuis le dernier appel (ensemble réutilisé). */
  snapshot(): ReadonlySet<string> {
    this.snapshotSet.clear();
    for (const c of this.held) this.snapshotSet.add(c);
    for (const c of this.tapped) this.snapshotSet.add(c);
    this.tapped.clear();
    return this.snapshotSet;
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.onBlur);
  }
}

const ACTIVATE_CODES: ReadonlySet<string> = new Set(['Enter', 'NumpadEnter', 'Space']);

/**
 * Entrée ou Espace sur un contrôle du menu parent, de ses panneaux ou de l'addition : le
 * navigateur l'active (addendum 0.4.1 A5). Ailleurs (HUD de l'enfant), ces touches restent au jeu.
 */
function activatesParentControl(e: KeyboardEvent): boolean {
  return (
    ACTIVATE_CODES.has(e.code) &&
    e.target instanceof Element &&
    e.target.closest('.parent-menu') !== null
  );
}

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}
