import { describe, expect, it } from 'vitest';
import {
  claimsPlayer2,
  COPILOT_ACTIONS,
  COPILOT_INFO,
  CopilotCooldowns,
  keyLabel,
  P2_NUMPAD,
  P2_PAD,
} from '../../../src/copilot/CopilotActions';
import { CopilotController } from '../../../src/copilot/CopilotController';
import type { CopilotAction } from '../../../src/copilot/CopilotActions';
import { isNumpadControl, P1_KEYBOARD } from '../../../src/input/bindings';

describe('CopilotActions — correspondances du GDD §11', () => {
  const expected: Record<CopilotAction, [string, string]> = {
    COPILOT_BALLOON: ['DPAD_UP', 'Numpad1'],
    COPILOT_HERD: ['DPAD_RIGHT', 'Numpad2'],
    COPILOT_RAINBOW: ['DPAD_DOWN', 'Numpad3'],
    COPILOT_PARTY: ['DPAD_LEFT', 'Numpad4'],
    COPILOT_WHERE: ['A', 'Numpad5'],
    COPILOT_COUNT: ['B', 'Numpad6'],
    COPILOT_LETTER: ['X', 'Numpad7'],
    COPILOT_TIME: ['Y', 'Numpad8'],
    // Photo-souvenir (addendum 0.2 §8) : Select (retour de test du 13 novembre) ; 9 au pavé.
    COPILOT_PHOTO: ['VIEW', 'Numpad9'],
  };

  it.each(Object.entries(expected))('%s : manette 2 et pavé numérique (recette M6)', (a, c) => {
    const info = COPILOT_INFO[a as CopilotAction];
    expect([info.pad, info.key]).toEqual(c);
  });

  it('recharges de 5 à 10 s pour la magie', () => {
    for (const a of COPILOT_ACTIONS.filter((x) => x !== 'COPILOT_PHOTO')) {
      expect(COPILOT_INFO[a].cooldown).toBeGreaterThanOrEqual(5);
      expect(COPILOT_INFO[a].cooldown).toBeLessThanOrEqual(10);
    }
  });

  it('photo : 3 s au moins entre deux photos', () => {
    expect(COPILOT_INFO.COPILOT_PHOTO.cooldown).toBe(3);
    expect(COPILOT_INFO.COPILOT_PHOTO.icon).toBe('📷');
  });

  it('photo sur Select (toutes les manettes en ont un), au relâchement et sans Start', () => {
    const pads = P2_PAD.bindings.map((b) => b.control);
    const keys = P2_NUMPAD.bindings.map((b) => b.control);
    expect(new Set(pads).size).toBe(pads.length);
    expect(new Set(keys).size).toBe(keys.length);
    expect(P2_PAD.bindings.filter((b) => b.control === 'VIEW')).toEqual([
      { control: 'VIEW', action: 'COPILOT_PHOTO', onRelease: true, unlessDown: 'MENU' },
    ]);
    // Retour de test (13 novembre 2026) : une manette façon Super Nintendo n'a pas de gâchettes.
    expect(pads.some((c) => c === 'LT' || c === 'RT')).toBe(false);
  });

  it('aiguillage : LB / RB à la manette, 0 / point du pavé au clavier', () => {
    const pad = (c: string) => P2_PAD.bindings.find((b) => b.control === c)?.action;
    const key = (c: string) => P2_NUMPAD.bindings.find((b) => b.control === c)?.action;
    expect([pad('LB'), pad('RB')]).toEqual(['JUNCTION_LEFT', 'JUNCTION_RIGHT']);
    expect([key('Numpad0'), key('NumpadDecimal')]).toEqual(['JUNCTION_LEFT', 'JUNCTION_RIGHT']);
  });

  it('le menu parent reste accessible (View + Menu 3 s ; Ctrl+P est au clavier de J1)', () => {
    expect(P2_PAD.chords[0]).toMatchObject({ controls: ['VIEW', 'MENU'], action: 'PARENT_MENU' });
    expect(P1_KEYBOARD.bindings.some((b) => b.control === 'Ctrl+KeyP')).toBe(true);
  });

  it('un clavier, deux joueurs : le copilote n’a que le pavé, J1 rien d’indispensable dessus', () => {
    for (const b of P2_NUMPAD.bindings) expect(isNumpadControl(b.control), b.control).toBe(true);
    // Seule Entrée du pavé (dépôt, doublon d'Entrée) est au pavé chez J1 : elle passe au copilote.
    const p1Numpad = P1_KEYBOARD.bindings.filter((b) => isNumpadControl(b.control));
    expect(p1Numpad.map((b) => b.control)).toEqual(['NumpadEnter']);
    expect(P1_KEYBOARD.bindings.some((b) => b.control === 'Enter')).toBe(true);
  });

  it('une manette devient copilote en touchant un de ses boutons (pas les gâchettes)', () => {
    expect(claimsPlayer2(new Set(['A']))).toBe(true);
    expect(claimsPlayer2(new Set(['LB']))).toBe(true);
    expect(claimsPlayer2(new Set(['VIEW']))).toBe(true);
    expect(claimsPlayer2(new Set(['LT', 'RT']))).toBe(false);
    expect(claimsPlayer2(new Set())).toBe(false);
  });
});

describe('keyLabel — libellé d’une touche du pavé dans le HUD du copilote', () => {
  it('le chiffre gravé sur la touche (verrouillage numérique ou non)', () => {
    expect(keyLabel('Numpad1')).toBe('1');
    expect(keyLabel('Numpad8')).toBe('8');
  });

  it('chaque action du copilote a un chiffre distinct', () => {
    const labels = COPILOT_ACTIONS.map((a) => keyLabel(COPILOT_INFO[a].key));
    for (const l of labels) expect(l).toMatch(/^\d$/);
    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe('CopilotCooldowns', () => {
  it('prête au départ, puis rechargée après sa durée', () => {
    const c = new CopilotCooldowns();
    expect(c.ready('COPILOT_PARTY', 0)).toBe(true);
    c.use('COPILOT_PARTY', 10);
    const d = COPILOT_INFO.COPILOT_PARTY.cooldown;
    expect(c.ready('COPILOT_PARTY', 10 + d - 0.01)).toBe(false);
    expect(c.progress('COPILOT_PARTY', 10 + d / 2)).toBeCloseTo(0.5);
    expect(c.ready('COPILOT_PARTY', 10 + d)).toBe(true);
    expect(c.progress('COPILOT_PARTY', 10 + d)).toBe(1);
  });

  it('chaque action a sa propre recharge', () => {
    const c = new CopilotCooldowns();
    c.use('COPILOT_PARTY', 0);
    expect(c.ready('COPILOT_RAINBOW', 0)).toBe(true);
  });
});

describe('CopilotController', () => {
  const world = (accept: boolean) => {
    const ran: CopilotAction[] = [];
    return {
      ran,
      run: (a: CopilotAction) => {
        ran.push(a);
        return accept;
      },
      can: () => accept,
    };
  };

  it('une action acceptée lance sa recharge ; un second appui est refusé', () => {
    const w = world(true);
    const c = new CopilotController(w);
    expect(c.handle('COPILOT_RAINBOW', 0)).toBe(true);
    expect(c.handle('COPILOT_RAINBOW', 1)).toBe(false);
    expect(w.ran).toEqual(['COPILOT_RAINBOW']);
  });

  it('une action impossible maintenant ne consomme pas sa recharge', () => {
    const w = world(false);
    const c = new CopilotController(w);
    expect(c.handle('COPILOT_COUNT', 0)).toBe(false);
    expect(c.status(0).find((s) => s.action === 'COPILOT_COUNT')).toMatchObject({
      progress: 1,
      available: false,
    });
  });

  it('état pour le HUD : recharge en cours et disponibilité', () => {
    const c = new CopilotController(world(true));
    c.handle('COPILOT_LETTER', 0);
    const s = c.status(COPILOT_INFO.COPILOT_LETTER.cooldown / 2);
    expect(s).toHaveLength(COPILOT_ACTIONS.length);
    expect(s.find((x) => x.action === 'COPILOT_LETTER')).toMatchObject({
      progress: 0.5,
      available: true,
    });
  });
});
