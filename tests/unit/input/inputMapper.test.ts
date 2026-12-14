import { beforeEach, describe, expect, it } from 'vitest';
import type { ActionEvent, Slot } from '../../../src/input/actions';
import { P1_KEYBOARD, P1_PAD, type BindingSet } from '../../../src/input/bindings';
import { InputMapper, type DeviceFrame } from '../../../src/input/InputMapper';

let events: ActionEvent[];
let mapper: InputMapper;
const emit = (e: ActionEvent): void => {
  events.push(e);
};

function pad(slot: Slot | null, ...controls: string[]): DeviceFrame {
  return { device: 'pad0', slot, bindings: P1_PAD, down: new Set(controls) };
}

function keyboard(...codes: string[]): DeviceFrame {
  return { device: 'keyboard', slot: 'P1', bindings: P1_KEYBOARD, down: new Set(codes) };
}

/** Rejoue une suite d'états d'appareil, un toutes les `stepMs`. */
function play(frames: DeviceFrame[][], stepMs = 16): void {
  frames.forEach((f, i) => mapper.update(i * stepMs, f, emit));
}

const actions = (): string[] => events.map((e) => `${e.action}:${e.phase}`);

beforeEach(() => {
  events = [];
  mapper = new InputMapper();
});

describe('InputMapper — manette J1', () => {
  it('A produit ACCELERATE (appui), sur le front montant seulement', () => {
    mapper.update(0, [pad('P1', 'A')], emit);
    mapper.update(16, [pad('P1', 'A')], emit);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: 'ACCELERATE',
      phase: 'press',
      slot: 'P1',
      device: 'pad0',
    });
  });

  it.each([
    ['B', 'BRAKE'],
    ['X', 'WHISTLE'],
    ['Y', 'CAMERA'],
    ['DPAD_LEFT', 'JUNCTION_LEFT'],
    ['DPAD_RIGHT', 'JUNCTION_RIGHT'],
    ['STICK_LEFT', 'JUNCTION_LEFT'],
    ['STICK_RIGHT', 'JUNCTION_RIGHT'],
    ['MENU', 'DEPOT'],
    ['DPAD_UP', 'LIGHTS_ON'],
    ['DPAD_DOWN', 'LIGHTS_OFF'],
  ])('%s produit %s', (control, action) => {
    mapper.update(0, [pad('P1', control)], emit);
    expect(actions()).toEqual([`${action}:press`]);
  });

  it.each(['LB', 'RB', 'LT', 'RT', 'RS', 'VIEW'])('%s est ignoré pour J1', (control) => {
    mapper.update(0, [pad('P1', control)], emit);
    expect(events).toEqual([]);
  });

  it('A maintenu monte d’un cran toutes les 0,6 s', () => {
    for (let t = 0; t <= 1300; t += 50) mapper.update(t, [pad('P1', 'A')], emit);
    expect(actions()).toEqual(['ACCELERATE:press', 'ACCELERATE:repeat', 'ACCELERATE:repeat']);
    expect(events.map((e) => e.timeMs)).toEqual([0, 600, 1200]);
  });

  it('B maintenu répète aussi (le contrôleur de vitesse décide de s’arrêter à ARRÊT)', () => {
    for (let t = 0; t <= 700; t += 50) mapper.update(t, [pad('P1', 'B')], emit);
    expect(actions()).toEqual(['BRAKE:press', 'BRAKE:repeat']);
  });

  it('le sifflet ne se répète pas quand on le maintient', () => {
    for (let t = 0; t <= 3000; t += 50) mapper.update(t, [pad('P1', 'X')], emit);
    expect(actions()).toEqual(['WHISTLE:press']);
  });

  it('rate-limit : un changement de cran au plus toutes les 250 ms', () => {
    // A appuyé/relâché toutes les 50 ms pendant 1 s.
    for (let t = 0; t < 1000; t += 50) {
      mapper.update(t, [pad('P1', ...((t / 50) % 2 === 0 ? ['A'] : []))], emit);
    }
    expect(events.map((e) => e.timeMs)).toEqual([0, 300, 600, 900]);
  });

  it('rate-limit : spammer X ne laisse passer qu’un sifflet toutes les 0,8 s', () => {
    for (let t = 0; t < 2000; t += 40) {
      mapper.update(t, [pad('P1', ...((t / 40) % 2 === 0 ? ['X'] : []))], emit);
    }
    expect(events.map((e) => e.timeMs)).toEqual([0, 800, 1600]);
  });

  it('croix et stick dans la même direction ne donnent qu’un seul appui', () => {
    play([[pad('P1', 'DPAD_LEFT')], [pad('P1', 'DPAD_LEFT', 'STICK_LEFT')]]);
    expect(actions()).toEqual(['JUNCTION_LEFT:press']);
  });

  describe('Menu, View+Menu et menu parent', () => {
    it('Menu n’ouvre pas le dépôt si View est déjà maintenu', () => {
      play([[pad('P1', 'VIEW')], [pad('P1', 'VIEW', 'MENU')]]);
      expect(actions()).toEqual([]);
    });

    it('View + Menu maintenus 3 s ouvrent le menu parent, une seule fois', () => {
      for (let t = 0; t <= 5000; t += 100) mapper.update(t, [pad('P1', 'VIEW', 'MENU')], emit);
      expect(actions()).toEqual(['PARENT_MENU:press']);
      expect(events[0]?.timeMs).toBe(3000);
    });

    it('relâcher avant 3 s annule le menu parent', () => {
      for (let t = 0; t <= 2900; t += 100) mapper.update(t, [pad('P1', 'VIEW', 'MENU')], emit);
      mapper.update(3000, [pad('P1')], emit);
      for (let t = 3100; t <= 5000; t += 100) mapper.update(t, [pad('P1', 'VIEW', 'MENU')], emit);
      expect(actions()).toEqual([]);
    });
  });

  it('une manette sans joueur attribué ne produit rien', () => {
    mapper.update(0, [pad(null, 'A', 'X')], emit);
    expect(events).toEqual([]);
  });

  it('l’appui qui attribue la manette compte (front montant à l’attribution)', () => {
    mapper.update(0, [pad(null, 'A')], emit);
    mapper.update(16, [pad('P1', 'A')], emit);
    expect(actions()).toEqual(['ACCELERATE:press']);
  });
});

describe('InputMapper — clavier J1 de secours', () => {
  it.each([
    ['ArrowUp', 'ACCELERATE'],
    ['ArrowDown', 'BRAKE'],
    ['ArrowLeft', 'JUNCTION_LEFT'],
    ['ArrowRight', 'JUNCTION_RIGHT'],
    // WASD (ZQSD sur un clavier français : `event.code` est la position), addendum 1.0.2
    ['KeyW', 'ACCELERATE'],
    ['KeyS', 'BRAKE'],
    ['KeyA', 'JUNCTION_LEFT'],
    ['KeyD', 'JUNCTION_RIGHT'],
    ['Space', 'WHISTLE'],
    ['KeyC', 'CAMERA'],
    ['Enter', 'DEPOT'],
    ['KeyH', 'LIGHTS_TOGGLE'],
    ['Ctrl+KeyP', 'PARENT_MENU'],
  ])('%s produit %s', (code, action) => {
    mapper.update(0, [keyboard(code)], emit);
    expect(actions()).toEqual([`${action}:press`]);
  });

  it('flèche haut maintenue répète comme A', () => {
    for (let t = 0; t <= 650; t += 50) mapper.update(t, [keyboard('ArrowUp')], emit);
    expect(actions()).toEqual(['ACCELERATE:press', 'ACCELERATE:repeat']);
  });
});

describe('InputMapper — deux joueurs', () => {
  const P2_SAME: BindingSet = P1_PAD;

  it('chaque joueur a son propre rate-limit', () => {
    mapper.update(
      0,
      [
        { device: 'pad0', slot: 'P1', bindings: P1_PAD, down: new Set(['X']) },
        { device: 'pad1', slot: 'P2', bindings: P2_SAME, down: new Set(['X']) },
      ],
      emit,
    );
    expect(events.map((e) => `${e.slot}:${e.action}`)).toEqual(['P1:WHISTLE', 'P2:WHISTLE']);
  });

  it('deux appareils du même joueur partagent son rate-limit', () => {
    mapper.update(0, [pad('P1', 'X'), keyboard('Space')], emit);
    expect(actions()).toEqual(['WHISTLE:press']);
  });
});

describe('InputMapper — appui bref au relâchement (Select, la photo du copilote)', () => {
  const SELECT: BindingSet = {
    bindings: [{ control: 'VIEW', action: 'COPILOT_PHOTO', onRelease: true, unlessDown: 'MENU' }],
    chords: [{ controls: ['VIEW', 'MENU'], holdMs: 3000, action: 'PARENT_MENU' }],
  };
  const p2 = (slot: Slot | null, ...controls: string[]): DeviceFrame => ({
    device: 'pad1',
    slot,
    bindings: SELECT,
    down: new Set(controls),
  });

  it('l’action part quand on relâche, une seule fois, même après un long appui', () => {
    for (let t = 0; t <= 2000; t += 50) mapper.update(t, [p2('P2', 'VIEW')], emit);
    expect(events).toEqual([]);
    mapper.update(2050, [p2('P2')], emit);
    mapper.update(2100, [p2('P2')], emit);
    expect(actions()).toEqual(['COPILOT_PHOTO:press']);
  });

  it('Start pendant l’appui (menu parent) : rien ne part, l’accord ouvre le menu', () => {
    mapper.update(0, [p2('P2', 'VIEW')], emit);
    for (let t = 100; t <= 3200; t += 100) mapper.update(t, [p2('P2', 'VIEW', 'MENU')], emit);
    mapper.update(3300, [p2('P2', 'VIEW')], emit);
    mapper.update(3400, [p2('P2')], emit);
    expect(actions()).toEqual(['PARENT_MENU:press']);
  });

  it('Start déjà enfoncé, puis Select : rien ne part', () => {
    play([[p2('P2', 'MENU')], [p2('P2', 'MENU', 'VIEW')], [p2('P2', 'MENU')], [p2('P2')]]);
    expect(events).toEqual([]);
  });

  it('l’appui qui attribue la manette compte, la manette perdue en cours d’appui non', () => {
    play([[p2(null, 'VIEW')], [p2('P2', 'VIEW')], [p2('P2')]]);
    expect(actions()).toEqual(['COPILOT_PHOTO:press']);
    events = [];
    mapper = new InputMapper();
    play([[p2('P2', 'VIEW')], [p2(null, 'VIEW')], [p2('P2')]]);
    expect(events).toEqual([]);
  });
});
