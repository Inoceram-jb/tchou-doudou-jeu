import { describe, expect, it } from 'vitest';
import { claimsPlayer1 } from '../../../src/input/bindings';

/**
 * Retour de recette M3 : au premier lancement, l'écran titre est le dépôt et l'enfant fait
 * d'abord tourner la rotonde (croix ou stick). La première manette qui touche un bouton de
 * jeu devient J1, sans attendre un A (qui validait aussitôt la loco).
 */
describe('Quelle manette devient J1 ?', () => {
  it.each([
    'A',
    'B',
    'X',
    'Y',
    'DPAD_LEFT',
    'DPAD_RIGHT',
    'DPAD_UP',
    'DPAD_DOWN',
    'STICK_LEFT',
    'STICK_RIGHT',
    'MENU',
  ])('%s : un bouton de jeu ⇒ cette manette devient J1', (control) => {
    expect(claimsPlayer1(new Set([control]))).toBe(true);
  });

  it.each(['LB', 'RB', 'LT', 'RT', 'VIEW', 'LS', 'RS', 'GUIDE'])(
    '%s : bouton ignoré pour J1 ⇒ ne réclame rien',
    (control) => {
      expect(claimsPlayer1(new Set([control]))).toBe(false);
    },
  );

  it('rien d’enfoncé ⇒ rien', () => {
    expect(claimsPlayer1(new Set())).toBe(false);
  });
});
