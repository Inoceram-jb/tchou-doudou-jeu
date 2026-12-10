import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BINDINGS,
  padSettings,
  sanitizeBindings,
  setKeyboardControl,
  setPadControl,
  setPadGlyphs,
} from '../../../src/input/bindingSettings';

const DS3 = '054c:0268';

describe('réglages des touches : lecture prudente de la sauvegarde (sanitize)', () => {
  it('absent, corrompu ou de mauvais type : aucun choix', () => {
    for (const raw of [undefined, null, 42, 'x', [], { keyboard: 3, pads: [] }]) {
      expect(sanitizeBindings(raw)).toEqual(DEFAULT_BINDINGS);
    }
  });

  it('garde les choix valides, oublie le reste (action, contrôle, clé, symboles)', () => {
    const raw = {
      keyboard: { ACCELERATE: 'KeyW', BRAKE: 'Numpad2', PARENT_MENU: 'KeyM', NOPE: 'KeyN' },
      pads: {
        [DS3]: { controls: { CAMERA: 'RB', WHISTLE: 'VIEW', BRAKE: 7 }, glyphs: 'nintendo' },
        'manette vide': { controls: {}, glyphs: 'auto' },
        'symboles inconnus': { controls: { CAMERA: 'LB' }, glyphs: 'sega' },
        '': { controls: { CAMERA: 'LB' }, glyphs: 'xbox' },
      },
    };
    expect(sanitizeBindings(raw)).toEqual({
      keyboard: { ACCELERATE: 'KeyW' },
      pads: {
        [DS3]: { controls: { CAMERA: 'RB' }, glyphs: 'nintendo' },
        'symboles inconnus': { controls: { CAMERA: 'LB' }, glyphs: 'auto' },
      },
    });
  });

  it('deux actions sur le même contrôle : la dernière le garde, l’autre prend sa touche', () => {
    const fixed = sanitizeBindings({ keyboard: { ACCELERATE: 'KeyW', WHISTLE: 'KeyW' } });
    expect(fixed.keyboard).toEqual({ WHISTLE: 'KeyW', ACCELERATE: 'Space' });
    expect(sanitizeBindings(fixed)).toEqual(fixed);
  });

  it('au plus 16 manettes gardées', () => {
    const pads = Object.fromEntries(
      Array.from({ length: 20 }, (_, i) => [`pad ${i}`, { controls: {}, glyphs: 'xbox' }]),
    );
    expect(Object.keys(sanitizeBindings({ pads }).pads)).toHaveLength(16);
  });
});

describe('réglages des touches : changer, échanger, revenir au défaut', () => {
  it('clavier : la touche choisie et l’échange', () => {
    const s = setKeyboardControl(DEFAULT_BINDINGS, 'ACCELERATE', 'Space');
    expect(s.keyboard).toEqual({ ACCELERATE: 'Space', WHISTLE: 'ArrowUp' });
    expect(s.pads).toEqual({});
  });

  it('manette : par clé, sans toucher aux autres manettes', () => {
    let s = setPadGlyphs(DEFAULT_BINDINGS, 'autre', 'playstation');
    s = setPadControl(s, DS3, 'ACCELERATE', 'X');
    expect(padSettings(s, DS3)).toEqual({
      controls: { ACCELERATE: 'X', WHISTLE: 'A' },
      glyphs: 'auto',
    });
    expect(padSettings(s, 'autre')).toEqual({ controls: {}, glyphs: 'playstation' });
    expect(padSettings(s, 'inconnue')).toEqual({ controls: {}, glyphs: 'auto' });
  });

  it('une manette revenue aux défauts (touches et symboles) disparaît de la sauvegarde', () => {
    let s = setPadControl(DEFAULT_BINDINGS, DS3, 'ACCELERATE', 'X');
    s = setPadGlyphs(s, DS3, 'xbox');
    s = setPadControl(s, DS3, 'ACCELERATE', 'A');
    expect(s.pads[DS3]).toEqual({ controls: {}, glyphs: 'xbox' });
    s = setPadGlyphs(s, DS3, 'auto');
    expect(s.pads).toEqual({});
  });

  it('une 17e manette chasse la plus ancienne', () => {
    let s = DEFAULT_BINDINGS;
    for (let i = 0; i < 17; i++) s = setPadGlyphs(s, `pad ${i}`, 'xbox');
    expect(Object.keys(s.pads)).toHaveLength(16);
    expect(s.pads['pad 0']).toBeUndefined();
    expect(s.pads['pad 16']).toBeDefined();
  });
});
