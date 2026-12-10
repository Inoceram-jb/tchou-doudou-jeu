import { describe, expect, it } from 'vitest';
import { PressCapture, type CapturedPress } from '../../../src/input/PressCapture';

/** Manettes branchées et leurs contrôles enfoncés, modifiables d'un pas à l'autre. */
function pads(initial: Record<number, string[]>) {
  const state = new Map(Object.entries(initial).map(([k, v]) => [Number(k), new Set(v)]));
  return {
    set: (pad: number, down: string[]) => state.set(pad, new Set(down)),
    observe: (capture: PressCapture) =>
      capture.observe(state.keys(), (pad) => state.get(pad) ?? new Set()),
  };
}

describe('PressCapture : « Appuie sur… » au menu parent', () => {
  it('le prochain appui, mais pas le bouton déjà tenu au départ (A qui a lancé la capture)', () => {
    const capture = new PressCapture();
    const got: CapturedPress[] = [];
    const p = pads({ 0: ['A'] });
    capture.start((press) => (got.push(press), true));
    p.observe(capture);
    p.observe(capture);
    expect(got).toEqual([]);
    p.set(0, ['A', 'X']);
    p.observe(capture);
    expect(got).toEqual([{ pad: 0, control: 'X' }]);
  });

  it('reste active jusqu’au relâchement du bouton pris (il ne fait rien d’autre)', () => {
    const capture = new PressCapture();
    const p = pads({ 0: [] });
    capture.start(() => true);
    p.observe(capture);
    p.set(0, ['B']);
    p.observe(capture);
    expect(capture.active).toBe(true);
    p.observe(capture);
    expect(capture.active).toBe(true);
    p.set(0, []);
    p.observe(capture);
    expect(capture.active).toBe(false);
  });

  it('un appui refusé (bouton réservé) : elle continue d’écouter', () => {
    const capture = new PressCapture();
    const got: string[] = [];
    const p = pads({ 0: [] });
    capture.start(({ control }) => (got.push(control), control !== 'VIEW'));
    p.observe(capture);
    p.set(0, ['VIEW']);
    p.observe(capture);
    p.set(0, ['VIEW', 'Y']);
    p.observe(capture);
    expect(got).toEqual(['VIEW', 'Y']);
  });

  it('une manette qui apparaît pendant la capture : son premier appui compte', () => {
    const capture = new PressCapture();
    const got: CapturedPress[] = [];
    const p = pads({ 0: [] });
    capture.start((press) => (got.push(press), true));
    p.observe(capture);
    p.set(1, ['BTN14']);
    p.observe(capture);
    expect(got).toEqual([{ pad: 1, control: 'BTN14' }]);
  });

  it('annulée (Échap, menu fermé) : plus rien n’est pris', () => {
    const capture = new PressCapture();
    const got: CapturedPress[] = [];
    const p = pads({ 0: [] });
    capture.start((press) => (got.push(press), true));
    p.observe(capture);
    capture.cancel();
    p.set(0, ['A']);
    p.observe(capture);
    expect(got).toEqual([]);
    expect(capture.active).toBe(false);
  });
});
