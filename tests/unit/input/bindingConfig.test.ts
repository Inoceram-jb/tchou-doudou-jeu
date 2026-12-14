import { describe, expect, it } from 'vitest';
import type { Action } from '../../../src/input/actions';
import {
  assignControl,
  bindableActions,
  KEYBOARD_DEFAULTS as KEYBOARD,
  mergeBindings,
  PAD_DEFAULTS as PAD,
  padKey,
  primaryControl,
} from '../../../src/input/bindingConfig';
import { P1_KEYBOARD, P1_PAD, type BindingSet } from '../../../src/input/bindings';

/** Ce que fait chaque contrôle : `contrôle → action` (lecture simple des tables fusionnées). */
const table = (set: BindingSet): Record<string, Action> =>
  Object.fromEntries(set.bindings.map((b) => [b.control, b.action]));

describe('configuration des touches : fusion avec les tables par défaut (addendum 0.2 §7)', () => {
  it('sans choix du parent, la table par défaut', () => {
    expect(mergeBindings(PAD, {})).toEqual(P1_PAD);
    expect(mergeBindings(KEYBOARD, {})).toEqual(P1_KEYBOARD);
  });

  it('le choix remplace le premier contrôle de l’action ; le stick reste à l’aiguillage', () => {
    const merged = table(mergeBindings(PAD, { JUNCTION_LEFT: 'BTN14' }));
    expect(merged.BTN14).toBe('JUNCTION_LEFT');
    expect(merged.STICK_LEFT).toBe('JUNCTION_LEFT');
    expect(merged.DPAD_LEFT).toBeUndefined();
  });

  it('un contrôle repris par une autre action quitte celle qui l’avait en second', () => {
    const merged = table(mergeBindings(PAD, { ACCELERATE: 'STICK_RIGHT' }));
    expect(merged.STICK_RIGHT).toBe('ACCELERATE');
    expect(merged.DPAD_RIGHT).toBe('JUNCTION_RIGHT');
    expect(merged.A).toBeUndefined();
  });

  it('Menu ne compte pas quand View est tenu (accord du menu parent), quelle que soit l’action', () => {
    const merged = mergeBindings(PAD, { WHISTLE: 'MENU', DEPOT: 'X' });
    expect(merged.bindings.find((b) => b.control === 'MENU')).toEqual({
      control: 'MENU',
      action: 'WHISTLE',
      unlessDown: 'VIEW',
    });
    expect(merged.bindings.find((b) => b.control === 'X')?.unlessDown).toBeUndefined();
    expect(merged.chords).toEqual(P1_PAD.chords);
  });

  it('au clavier, WASD reste en second quand le parent change une flèche (addendum 1.0.2)', () => {
    const merged = table(mergeBindings(KEYBOARD, { ACCELERATE: 'KeyX' }));
    expect(merged.KeyX).toBe('ACCELERATE');
    expect(merged.KeyW).toBe('ACCELERATE');
    expect(merged.ArrowUp).toBeUndefined();
  });

  it('une lettre de WASD prise par une autre action quitte la conduite', () => {
    const merged = table(mergeBindings(KEYBOARD, { WHISTLE: 'KeyW' }));
    expect(merged.KeyW).toBe('WHISTLE');
    expect(merged.ArrowUp).toBe('ACCELERATE');
    expect(merged.Space).toBeUndefined();
  });

  it('au clavier, Ctrl+P reste au menu parent et Entrée du pavé au dépôt', () => {
    const merged = table(mergeBindings(KEYBOARD, { DEPOT: 'KeyD' }));
    expect(merged.KeyD).toBe('DEPOT');
    expect(merged.NumpadEnter).toBe('DEPOT');
    expect(merged.Enter).toBeUndefined();
    expect(merged['Ctrl+KeyP']).toBe('PARENT_MENU');
  });

  it('actions réglables : celles de J1 qui ont une touche par défaut, sans le menu parent', () => {
    expect(bindableActions(PAD)).toEqual([
      'ACCELERATE',
      'BRAKE',
      'WHISTLE',
      'CAMERA',
      'JUNCTION_LEFT',
      'JUNCTION_RIGHT',
      'DEPOT',
      'LIGHTS_ON',
      'LIGHTS_OFF',
    ]);
    expect(bindableActions(KEYBOARD)).toEqual([
      'ACCELERATE',
      'BRAKE',
      'JUNCTION_LEFT',
      'JUNCTION_RIGHT',
      'WHISTLE',
      'CAMERA',
      'DEPOT',
      'LIGHTS_TOGGLE',
    ]);
  });
});

describe('réattribuer une touche : en cas de conflit, les deux touches s’échangent', () => {
  it('« avancer » sur X : le sifflet prend A', () => {
    const map = assignControl(PAD, {}, 'ACCELERATE', 'X');
    expect(map).toEqual({ ACCELERATE: 'X', WHISTLE: 'A' });
    const merged = table(mergeBindings(PAD, map));
    expect(merged.X).toBe('ACCELERATE');
    expect(merged.A).toBe('WHISTLE');
  });

  it('un contrôle libre : seule l’action change', () => {
    expect(assignControl(PAD, {}, 'CAMERA', 'RB')).toEqual({ CAMERA: 'RB' });
  });

  it('revenir à la touche par défaut efface le choix (et rend les seconds contrôles)', () => {
    const swapped = assignControl(PAD, {}, 'ACCELERATE', 'X');
    expect(assignControl(PAD, swapped, 'ACCELERATE', 'A')).toEqual({});
  });

  it('trois échanges de suite : chaque action garde un contrôle, aucun en double', () => {
    let map = assignControl(PAD, {}, 'ACCELERATE', 'Y');
    map = assignControl(PAD, map, 'WHISTLE', 'A');
    map = assignControl(PAD, map, 'CAMERA', 'X');
    const primaries = bindableActions(PAD).map((a) => primaryControl(PAD, map, a));
    expect(new Set(primaries).size).toBe(primaries.length);
    expect(primaryControl(PAD, map, 'ACCELERATE')).toBe('Y');
    expect(primaryControl(PAD, map, 'WHISTLE')).toBe('A');
    expect(primaryControl(PAD, map, 'CAMERA')).toBe('X');
  });

  it('sans effet : même touche, action du menu parent ou absente de l’appareil, contrôle réservé', () => {
    const map = { ACCELERATE: 'X', WHISTLE: 'A' } as const;
    expect(assignControl(PAD, map, 'ACCELERATE', 'X')).toBe(map);
    expect(assignControl(KEYBOARD, {}, 'PARENT_MENU', 'KeyM')).toEqual({});
    expect(assignControl(PAD, {}, 'LIGHTS_TOGGLE', 'LB')).toEqual({});
    expect(assignControl(PAD, {}, 'ACCELERATE', 'VIEW')).toEqual({});
    expect(assignControl(PAD, {}, 'ACCELERATE', 'GUIDE')).toEqual({});
    expect(assignControl(KEYBOARD, {}, 'WHISTLE', 'Numpad5')).toEqual({});
    expect(assignControl(KEYBOARD, {}, 'WHISTLE', 'Escape')).toEqual({});
    expect(assignControl(KEYBOARD, {}, 'WHISTLE', 'ArrowUp')).toEqual({
      WHISTLE: 'ArrowUp',
      ACCELERATE: 'Space',
    });
  });
});

describe('clé d’une manette dans la sauvegarde', () => {
  it('vendor:product quand Chrome le donne', () => {
    expect(padKey('PS3 GamePad (Vendor: 054c Product: 0268)')).toBe('054c:0268');
    expect(padKey('USB Gamepad  (STANDARD GAMEPAD Vendor: 0079 Product: 0011)')).toBe('0079:0011');
  });

  it('sinon son nom (X-input : toutes les manettes X-input partagent la même clé)', () => {
    expect(padKey('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe(
      'Xbox 360 Controller (XInput STANDARD GAMEPAD)',
    );
    expect(padKey('  ')).toBe('?');
    expect(padKey('x'.repeat(200))).toHaveLength(80);
  });
});
