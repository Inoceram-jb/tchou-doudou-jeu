import type { Action } from '../input/actions';

/** Ce qu'un bouton de manette fait dans le menu parent. */
export type MenuCommand =
  | { readonly focus: number }
  | { readonly adjust: -1 | 1 }
  | { readonly activate: true }
  | { readonly close: true };

/**
 * Menu parent à la manette (GDD §3.5) : croix ↑/↓ pour passer d'un réglage à l'autre, ←/→
 * pour le changer (volume, liste, case), A pour valider (bouton, case), B pour fermer.
 * `focus` : réglage choisi parmi `count`.
 */
export function padCommand(action: Action, focus: number, count: number): MenuCommand | null {
  switch (action) {
    case 'LIGHTS_ON':
      return { focus: Math.max(0, focus - 1) };
    case 'LIGHTS_OFF':
      return { focus: Math.min(count - 1, focus + 1) };
    case 'JUNCTION_LEFT':
      return { adjust: -1 };
    case 'JUNCTION_RIGHT':
      return { adjust: 1 };
    case 'ACCELERATE':
      return { activate: true };
    case 'BRAKE':
      return { close: true };
    default:
      return null;
  }
}
