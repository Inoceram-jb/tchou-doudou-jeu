// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../../src/core/EventBus';
import type { GameEvents } from '../../../src/core/events';
import type { Action } from '../../../src/input/actions';
import { DEFAULT_BINDINGS, type BindingsSettings } from '../../../src/input/bindingSettings';
import { InputSystem } from '../../../src/input/InputSystem';

const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)';
const DS3 = 'PS3 GamePad (Vendor: 054c Product: 0268)';
/** Manette inconnue, non standard, sans axe « hat » : 16 boutons, croix en boutons 12 à 15. */
const UNKNOWN = 'Manette inconnue (Vendor: 1234 Product: 5678)';

interface FakePad {
  id: string;
  mapping: string;
  connected: boolean;
  buttons: { pressed: boolean }[];
  axes: number[];
}
const fake = (id: string, mapping: string, buttons = 17): FakePad => ({
  id,
  mapping,
  connected: true,
  buttons: Array.from({ length: buttons }, () => ({ pressed: false })),
  axes: [0, 0, 0, 0],
});

let pads: (FakePad | null)[] = [];
let input: InputSystem;
let actions: Action[];
let now = 0;

beforeEach(() => {
  pads = [];
  vi.stubGlobal('navigator', { getGamepads: () => pads });
  const bus = new EventBus<GameEvents>();
  actions = [];
  bus.on('action', (e) => {
    if (e.phase === 'press') actions.push(e.action);
  });
  input = new InputSystem(bus);
  now = 0;
});
afterEach(() => {
  input.dispose();
  vi.unstubAllGlobals();
});

/** Un pas logique, une seconde plus tard (au-delà de toute fenêtre anti-rafale). */
const step = () => input.update((now += 1000));
/** Appui bref sur un bouton brut de la manette `pad`. */
function tap(pad: number, button: number): void {
  const b = pads[pad]?.buttons[button];
  if (!b) throw new Error(`bouton ${button} absent`);
  b.pressed = true;
  step();
  b.pressed = false;
  step();
}

const xboxChoice: BindingsSettings = {
  ...DEFAULT_BINDINGS,
  pads: { [XBOX]: { controls: { ACCELERATE: 'X', WHISTLE: 'A' }, glyphs: 'nintendo' } },
};

describe('InputSystem : les touches choisies par le parent (addendum 0.2 §7)', () => {
  it('manette : X avance et A siffle, sur cette manette seulement', () => {
    pads = [fake(XBOX, 'standard'), fake(DS3, '', 19)];
    input.setBindings(xboxChoice);
    tap(0, 2); // X
    tap(0, 0); // A
    expect(actions).toEqual(['ACCELERATE', 'WHISTLE']);
    // La DualShock 3 garde ses touches : ✕ (bouton 14) avance (elle n'est pas J1 : rien).
    expect(input.padBindings(1).bindings.find((b) => b.control === 'A')?.action).toBe('ACCELERATE');
  });

  it('symboles : ceux choisis par le parent ; touches de J1 pour le HUD', () => {
    pads = [fake(XBOX, 'standard')];
    input.setBindings(xboxChoice);
    expect(input.p1Family()).toBeNull();
    tap(0, 1); // B : la manette devient J1.
    expect(input.p1Family()).toBe('nintendo');
    expect(input.p1Bindings().bindings.find((b) => b.control === 'X')?.action).toBe('ACCELERATE');
  });

  it('une manette inconnue jouable par la seule configuration : un bouton brut fait J1 et aiguille', () => {
    pads = [fake(UNKNOWN, '', 16)];
    input.setBindings({
      ...DEFAULT_BINDINGS,
      pads: { '1234:5678': { controls: { JUNCTION_LEFT: 'BTN14' }, glyphs: 'auto' } },
    });
    tap(0, 14);
    expect(actions).toEqual(['JUNCTION_LEFT']);
    expect(input.p1Family()).toBe('generic');
  });

  it('clavier : W avance, et la page ne défile pas avec les touches du jeu', () => {
    input.setBindings({ ...DEFAULT_BINDINGS, keyboard: { ACCELERATE: 'KeyW' } });
    const w = new KeyboardEvent('keydown', { code: 'KeyW', cancelable: true });
    window.dispatchEvent(w);
    step();
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    step();
    expect(actions).toEqual(['ACCELERATE']);
    expect(w.defaultPrevented).toBe(true);
  });

  it('pendant une capture, l’appui pris ne fait aucune action, même tenu', () => {
    pads = [fake(XBOX, 'standard')];
    const got: string[] = [];
    input.capture.start(({ control }) => (got.push(control), true));
    step();
    const y = pads[0]?.buttons[3] as { pressed: boolean };
    y.pressed = true;
    step();
    step();
    y.pressed = false;
    step();
    expect(got).toEqual(['Y']);
    expect(actions).toEqual([]);
    expect(input.capture.active).toBe(false);
    tap(0, 3);
    expect(actions).toEqual(['CAMERA']);
  });
});
