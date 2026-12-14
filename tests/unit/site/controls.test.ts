import { describe, expect, it } from 'vitest';
import { COPILOT_ACTIONS, COPILOT_INFO } from '../../../src/copilot/CopilotActions';
import type { Action } from '../../../src/input/actions';
import { SITE_EN } from '../../../src/i18n/site/en';
import { SITE_FR } from '../../../src/i18n/site/fr';
import { P1_KEYBOARD, P1_PAD, P1_TOUCH } from '../../../src/input/bindings';
import { childControls, parentControls, padLabel, keyName } from '../../../src/site/controls';

const t = SITE_FR.controls;

/** Page d'accueil (addendum 0.5 B2) : le rappel des commandes suit les tables du jeu. */
describe('rappel des commandes', () => {
  const rows = childControls(t);
  const padControls = rows.flatMap((r) => r.pad);
  const keyControls = rows.flatMap((r) => r.keys);

  it('liste chaque action de l’enfant, à la manette et au clavier', () => {
    const actions = new Set(rows.flatMap((r) => r.actions));
    for (const b of [...P1_PAD.bindings, ...P1_KEYBOARD.bindings]) {
      if (b.action === 'PARENT_MENU') continue;
      expect(actions, b.action).toContain(b.action);
    }
  });

  it('prend les boutons et les touches dans les tables du jeu (sans doublon de touche)', () => {
    const pad = new Set(P1_PAD.bindings.map((b) => b.control));
    const keys = new Set(P1_KEYBOARD.bindings.map((b) => b.control));
    for (const c of padControls) expect(pad).toContain(c);
    for (const c of keyControls) expect(keys).toContain(c);
    expect(keyControls).not.toContain('NumpadEnter'); // Entrée suffit
    expect(padControls).not.toContain('STICK_LEFT'); // la croix suffit
  });

  it('A avance, B ralentit, X siffle, Y change de vue', () => {
    const pad = (action: Action) => rows.find((r) => r.actions.includes(action))!.pad;
    expect(pad('ACCELERATE')).toEqual(['A']);
    expect(pad('BRAKE')).toEqual(['B']);
    expect(pad('WHISTLE')).toEqual(['X']);
    expect(pad('CAMERA')).toEqual(['Y']);
    expect(rows[0]!.label).toBe('Avancer, aller plus vite');
  });

  it('nomme les touches dans la langue de la page', () => {
    expect(keyName('ArrowUp', t)).toBe('↑');
    expect(keyName('Space', t)).toBe('Espace');
    expect(keyName('Enter', t)).toBe('Entrée');
    expect(keyName('Enter', SITE_EN.controls)).toBe('Enter');
    expect(keyName('KeyC', t)).toBe('C');
    expect(keyName('Numpad7', t)).toBe('7');
    expect(padLabel('DPAD_LEFT')).toBe('←');
    expect(padLabel('MENU')).toBe('Menu');
    expect(padLabel('VIEW')).toBe('View');
  });

  it('WASD en second : ZQSD sur la page en français, WASD en anglais (addendum 1.0.2)', () => {
    const keys = (action: Action) => rows.find((r) => r.actions.includes(action))!.keys;
    expect(keys('ACCELERATE')).toEqual(['ArrowUp', 'KeyW']);
    expect(keys('JUNCTION_LEFT').map((k) => keyName(k, t))).toEqual(['←', '→', 'Q', 'D']);
    expect(keyName('KeyW', t)).toBe('Z');
    expect(keyName('KeyW', SITE_EN.controls)).toBe('W');
    expect(keyName('KeyA', SITE_EN.controls)).toBe('A');
  });

  it('menu parent : View + Menu 3 secondes, ou Ctrl + P', () => {
    const { menu } = parentControls(t);
    const chord = P1_PAD.chords.find((c) => c.action === 'PARENT_MENU')!;
    expect(menu.pad).toEqual(chord.controls);
    expect(menu.holdSeconds).toBe(chord.holdMs / 1000);
    expect(menu.keys).toEqual(['Ctrl', 'P']);
  });

  it('au doigt (addendum 0.8 D) : les commandes de l’écran, prises dans la table du jeu', () => {
    for (const b of P1_TOUCH.bindings) {
      if (b.control === 'T_HAT') continue; // le chapeau : au dépôt seulement
      const row = rows.find((r) => r.actions.includes(b.action));
      expect(row?.touch, b.control).toContain(b.control);
    }
    const touch = (action: Action) => rows.find((r) => r.actions.includes(action))!.touch;
    expect(touch('ACCELERATE')).toEqual(['T_ACCELERATE']);
    expect(touch('JUNCTION_LEFT')).toEqual(['T_LEFT', 'T_RIGHT']);
    expect(touch('LIGHTS_ON')).toEqual(['T_LIGHTS']);
  });

  it('menu parent au doigt : le coin, 3 secondes', () => {
    const chord = P1_TOUCH.chords.find((c) => c.action === 'PARENT_MENU')!;
    expect(parentControls(t).menu.touchHoldSeconds).toBe(chord.holdMs / 1000);
  });

  it('copilote : les boutons et les touches du pavé de ses actions', () => {
    const { copilot } = parentControls(t);
    expect(copilot.photo).toBe(COPILOT_INFO.COPILOT_PHOTO.pad);
    const keys = COPILOT_ACTIONS.map((a) => keyName(COPILOT_INFO[a].key, t));
    expect(copilot.keys).toEqual([keys[0], keys[keys.length - 1]]);
  });
});
