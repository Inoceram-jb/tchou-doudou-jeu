// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../../src/core/EventBus';
import type { GameEvents } from '../../../src/core/events';
import type { ActionEvent } from '../../../src/input/actions';
import { DEFAULT_BINDINGS } from '../../../src/input/bindingSettings';
import { InputSystem } from '../../../src/input/InputSystem';
import type { ControlsSetting } from '../../../src/save/schema';

let input: InputSystem;
let events: ActionEvent[];
let now = 0;

function start(controls: ControlsSetting = 'auto', touchScreen = false): void {
  input?.dispose();
  const bus = new EventBus<GameEvents>();
  events = [];
  bus.on('action', (e) => {
    if (e.phase === 'press') events.push(e);
  });
  input = new InputSystem(bus, DEFAULT_BINDINGS, {
    world: document.querySelector('canvas'),
    controls,
    touchScreen,
  });
}

beforeEach(() => {
  vi.stubGlobal('navigator', { getGamepads: () => [] });
  document.body.innerHTML = `
    <canvas></canvas>
    <div data-touch="T_WHISTLE"></div>
    <div data-touch="T_LIGHTS"></div>
    <div data-touch="T_CORNER"></div>`;
  now = 0;
  start();
});
afterEach(() => {
  input.dispose();
  vi.unstubAllGlobals();
});

const step = () => input.update((now += 1000));
function finger(selector: string, type: 'pointerdown' | 'pointerup'): void {
  document
    .querySelector(selector)!
    .dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 1, bubbles: true }));
}
function key(code: string): void {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  step();
  window.dispatchEvent(new KeyboardEvent('keyup', { code }));
  step();
}

describe('InputSystem : le doigt, appareil de J1 (addendum 0.8 §3)', () => {
  it('un toucher sur le sifflet : WHISTLE de J1, par le doigt', () => {
    finger('[data-touch="T_WHISTLE"]', 'pointerdown');
    finger('[data-touch="T_WHISTLE"]', 'pointerup');
    step();
    step();
    expect(events.map((e) => [e.action, e.slot, e.device])).toEqual([['WHISTLE', 'P1', 'touch']]);
  });

  it('les phares au doigt : un toucher les bascule ; le levier : avancer, par le doigt', () => {
    finger('[data-touch="T_LIGHTS"]', 'pointerdown');
    finger('[data-touch="T_LIGHTS"]', 'pointerup');
    step();
    input.touch.tap('T_ACCELERATE');
    step();
    expect(events.map((e) => [e.action, e.slot, e.device])).toEqual([
      ['LIGHTS_TOGGLE', 'P1', 'touch'],
      ['ACCELERATE', 'P1', 'touch'],
    ]);
  });

  it('le coin maintenu 3 s : le menu parent, une fois', () => {
    finger('[data-touch="T_CORNER"]', 'pointerdown');
    step();
    step();
    step();
    expect(events).toEqual([]);
    step();
    step();
    expect(events.map((e) => e.action)).toEqual(['PARENT_MENU']);
  });
});

describe('InputSystem : bascule tactile ↔ classique', () => {
  it('auto : un toucher passe en tactile, une touche du clavier en classique', () => {
    expect(input.controlMode).toBe('classic');
    finger('canvas', 'pointerdown');
    step();
    expect(input.controlMode).toBe('touch');
    key('Space');
    expect(input.controlMode).toBe('classic');
  });

  it('tablette : tactile au départ ; imposé par le parent, le mode ne bouge plus', () => {
    start('auto', true);
    expect(input.controlMode).toBe('touch');
    start('classic', true);
    finger('canvas', 'pointerdown');
    step();
    expect(input.controlMode).toBe('classic');
    input.setControls('touch');
    key('Space');
    expect(input.controlMode).toBe('touch');
  });
});
