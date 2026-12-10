import { describe, expect, it } from 'vitest';
import { KEYBOARD_DEFAULTS, mergeBindings, PAD_DEFAULTS } from '../../../src/input/bindingConfig';
import { P1_KEYBOARD, P1_PAD } from '../../../src/input/bindings';
import {
  controlGlyph,
  FACE_POSITIONS,
  GLYPH_FAMILIES,
  glyphSet,
  hudGlyphs,
  hudPlaces,
  keyGlyph,
  menuGlyph,
  type FacePosition,
} from '../../../src/ui/buttonGlyphs';

/** Symbole et couleur de chaque position : bas (A), droite (B), gauche (X), haut (Y). */
const faces = (family: Parameters<typeof glyphSet>[0]) =>
  FACE_POSITIONS.map((p) => [p, glyphSet(family).face[p].symbol, glyphSet(family).face[p].color]);

describe('buttonGlyphs : les symboles de la manette branchée (addendum 0.2 §6, C1b)', () => {
  it('Xbox : inchangé (A vert en bas, B rouge, X bleu, Y jaune)', () => {
    expect(faces('xbox')).toEqual([
      ['A', 'A', '#46a758'],
      ['B', 'B', '#e5484d'],
      ['X', 'X', '#3e8ede'],
      ['Y', 'Y', '#ffc53d'],
    ]);
  });

  it('PlayStation : ✕ bleu en bas, ○ rouge à droite, □ rose à gauche, △ vert en haut', () => {
    const ps = glyphSet('playstation').face;
    expect(FACE_POSITIONS.map((p) => ps[p].symbol)).toEqual(['✕', '○', '□', '△']);
    expect(ps.A.color).toBe(glyphSet('xbox').face.X.color); // Le bleu du HUD.
    expect(ps.B.color).toBe(glyphSet('xbox').face.B.color);
    expect(ps.X.color).toMatch(/^#/);
    expect(ps.Y.color).toMatch(/^#/);
    for (const p of FACE_POSITIONS) expect(ps[p].html).toContain('<svg');
  });

  it('Nintendo : lettres en position Nintendo, couleurs Super Nintendo (B jaune, A rouge, Y vert, X bleu)', () => {
    const xbox = glyphSet('xbox').face;
    expect(faces('nintendo')).toEqual([
      ['A', 'B', xbox.Y.color],
      ['B', 'A', xbox.B.color],
      ['X', 'Y', xbox.A.color],
      ['Y', 'X', xbox.X.color],
    ]);
  });

  it('générique : le losange de position, le point plein là où est le bouton', () => {
    const generic = glyphSet('generic').face;
    const filled = (p: FacePosition) => /<circle[^>]*data-on/.exec(generic[p].html)?.[0] ?? '';
    expect(filled('A')).toContain('cy="19"'); // En bas.
    expect(filled('Y')).toContain('cy="5"'); // En haut.
    expect(filled('B')).toContain('cx="19"'); // À droite.
    expect(filled('X')).toContain('cx="5"'); // À gauche.
  });

  it('clavier : la touche qui fait la même action que chaque bouton de la manette', () => {
    const keyboard = glyphSet('keyboard').face;
    for (const position of FACE_POSITIONS) {
      const action = P1_PAD.bindings.find((b) => b.control === position)?.action;
      const code = P1_KEYBOARD.bindings.find((b) => b.action === action)?.control ?? '';
      expect(keyboard[position].symbol, `${position} → ${action}`).toBe(keyGlyph(code).symbol);
    }
    expect(FACE_POSITIONS.map((p) => keyboard[p].symbol)).toEqual(['↑', '↓', '⎵', 'C']);
    expect(keyboard.X.wide).toBe(true); // La barre d'espace.
  });

  it('la croix ↑ ↓ (le chapeau, au dépôt) : la croix sur une manette, H au clavier', () => {
    for (const family of GLYPH_FAMILIES.filter((f) => f !== 'keyboard')) {
      expect(glyphSet(family).hat.symbol).toBe('✚');
    }
    expect(glyphSet('keyboard').hat.symbol).toBe('H');
  });

  it('tout contrôle a son symbole (menu parent) : face, croix, stick, gâchettes, bouton brut', () => {
    expect(controlGlyph('playstation', 'A').symbol).toBe('✕');
    expect(controlGlyph('nintendo', 'B').symbol).toBe('A');
    expect(controlGlyph('xbox', 'DPAD_LEFT').symbol).toBe('←');
    expect(controlGlyph('xbox', 'STICK_RIGHT').symbol).toBe('⇢');
    expect(controlGlyph('xbox', 'RB').symbol).toBe('RB');
    expect(controlGlyph('playstation', 'RB').symbol).toBe('R1');
    expect(controlGlyph('nintendo', 'LT').symbol).toBe('ZL');
    expect(controlGlyph('generic', 'BTN14').symbol).toBe('14');
    expect(controlGlyph('keyboard', 'KeyW').symbol).toBe('W');
    expect(controlGlyph('keyboard', 'Space').wide).toBe(true);
  });

  it('HUD : chaque pastille montre le bouton de son action (touches du parent comprises)', () => {
    const swapped = mergeBindings(PAD_DEFAULTS, { ACCELERATE: 'X', WHISTLE: 'A' });
    const hud = hudGlyphs('xbox', swapped);
    expect(FACE_POSITIONS.map((p) => hud.face[p].symbol)).toEqual(['X', 'B', 'A', 'Y']);
    expect(hud.face.A.color).toBe(glyphSet('xbox').face.X.color);
    expect(hud.hat.symbol).toBe('✚');
    const lights = mergeBindings(PAD_DEFAULTS, { LIGHTS_ON: 'LB' });
    expect(hudGlyphs('xbox', lights).hat.symbol).toBe('LB');
    const keys = mergeBindings(KEYBOARD_DEFAULTS, { ACCELERATE: 'KeyW', LIGHTS_TOGGLE: 'KeyL' });
    expect(FACE_POSITIONS.map((p) => hudGlyphs('keyboard', keys).face[p].symbol)).toEqual([
      'W',
      '↓',
      '⎵',
      'C',
    ]);
    expect(hudGlyphs('keyboard', keys).hat.symbol).toBe('L');
    expect(hudGlyphs('xbox', P1_PAD)).toEqual(glyphSet('xbox'));
    expect(hudGlyphs('keyboard', P1_KEYBOARD)).toEqual(glyphSet('keyboard'));
  });

  it('HUD : la pastille d’une action se place sur son bouton, la manette ne bouge pas', () => {
    // Retour de test (C2) : Avancer sur B, Freiner sur A ⇒ B reste à droite, avec la flèche.
    const swapped = mergeBindings(PAD_DEFAULTS, { ACCELERATE: 'B', BRAKE: 'A' });
    expect(hudPlaces('nintendo', swapped)).toEqual({ A: 'B', B: 'A', X: 'X', Y: 'Y' });
    expect(hudPlaces('xbox', P1_PAD)).toEqual({ A: 'A', B: 'B', X: 'X', Y: 'Y' });
    // Hors des quatre boutons (RB) : sa place, ou la première libre.
    const shoulder = mergeBindings(PAD_DEFAULTS, { ACCELERATE: 'RB', WHISTLE: 'A' });
    expect(hudPlaces('xbox', shoulder)).toEqual({ A: 'X', B: 'B', X: 'A', Y: 'Y' });
    const free = mergeBindings(PAD_DEFAULTS, { ACCELERATE: 'RB' });
    expect(hudPlaces('xbox', free)).toEqual({ A: 'A', B: 'B', X: 'X', Y: 'Y' });
    // Le clavier n'a pas de losange : chaque touche garde la place de son action.
    const keys = mergeBindings(KEYBOARD_DEFAULTS, { ACCELERATE: 'ArrowDown', BRAKE: 'ArrowUp' });
    expect(hudPlaces('keyboard', keys)).toEqual({ A: 'A', B: 'B', X: 'X', Y: 'Y' });
  });

  it('touches dessinées, sans mot', () => {
    expect(['ArrowLeft', 'ArrowRight', 'Enter', 'KeyH'].map((c) => keyGlyph(c).symbol)).toEqual([
      '←',
      '→',
      '⏎',
      'H',
    ]);
  });

  it('touche de l’album au dépôt : celle de Menu, ou celle choisie par le parent (0.3 D)', () => {
    expect(menuGlyph('xbox', P1_PAD).symbol).toBe('☰');
    expect(menuGlyph('playstation', P1_PAD).symbol).toBe('▶');
    expect(menuGlyph('keyboard', P1_KEYBOARD).symbol).toBe('⏎');
    expect(menuGlyph('xbox', mergeBindings(PAD_DEFAULTS, { DEPOT: 'RB' })).symbol).toBe('RB');
  });
});
