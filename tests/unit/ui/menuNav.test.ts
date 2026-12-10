import { describe, expect, it } from 'vitest';
import { padCommand } from '../../../src/ui/menuNav';

/** Menu parent à la manette (GDD §3.5, plan M7.3). */
describe('padCommand — le menu parent à la manette', () => {
  it('croix ↑/↓ : réglage précédent / suivant, sans sortir de la liste', () => {
    expect(padCommand('LIGHTS_OFF', 0, 5)).toEqual({ focus: 1 });
    expect(padCommand('LIGHTS_ON', 1, 5)).toEqual({ focus: 0 });
    expect(padCommand('LIGHTS_ON', 0, 5)).toEqual({ focus: 0 });
    expect(padCommand('LIGHTS_OFF', 4, 5)).toEqual({ focus: 4 });
  });

  it('croix ←/→ (et stick) : moins / plus sur le réglage choisi', () => {
    expect(padCommand('JUNCTION_LEFT', 2, 5)).toEqual({ adjust: -1 });
    expect(padCommand('JUNCTION_RIGHT', 2, 5)).toEqual({ adjust: 1 });
  });

  it('A : valide (bouton, case) ; B : ferme le menu', () => {
    expect(padCommand('ACCELERATE', 2, 5)).toEqual({ activate: true });
    expect(padCommand('BRAKE', 2, 5)).toEqual({ close: true });
  });

  it('les autres boutons ne font rien', () => {
    expect(padCommand('WHISTLE', 2, 5)).toBeNull();
    expect(padCommand('CAMERA', 2, 5)).toBeNull();
  });
});
