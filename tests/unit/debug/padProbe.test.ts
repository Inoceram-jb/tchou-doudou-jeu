import { describe, expect, it } from 'vitest';
import {
  PROBE_STEPS,
  PadProbe,
  REST_MS,
  RELEASE_MS,
  type ProbePad,
} from '../../../src/debug/padProbe';

const HAT_REST = 9 / 7;

/** Manette générique : 12 boutons, croix sur l'axe « hat » 9 (Chrome, DirectInput). */
function pad(pressed: number[] = [], axes: Record<number, number> = {}): ProbePad {
  return {
    id: 'USB Gamepad (Vendor: 0079 Product: 0011)',
    mapping: '',
    buttons: Array.from({ length: 12 }, (_, i) => ({ pressed: pressed.includes(i) })),
    axes: Array.from({ length: 10 }, (_, i) => axes[i] ?? (i === 9 ? HAT_REST : 0)),
  };
}

/** Sonde dont le repos est déjà relevé (un appui pour réveiller la manette, puis rien). */
function probeAtRest(): { probe: PadProbe; at: (ms: number, p: ProbePad) => void } {
  const probe = new PadProbe();
  let now = 0;
  const at = (ms: number, p: ProbePad) => {
    now += ms;
    probe.feed([p], now);
  };
  at(0, pad([3]));
  at(16, pad());
  at(REST_MS + 16, pad());
  return { probe, at };
}

/** Un appui tenu 100 ms puis relâché assez longtemps pour passer à l'étape suivante. */
function tap(at: (ms: number, p: ProbePad) => void, held: ProbePad): void {
  at(16, held);
  at(100, held);
  at(16, pad());
  at(RELEASE_MS + 16, pad());
}

describe('PadProbe (sonde des manettes, ?scene=padprobe)', () => {
  it("attend une manette, puis le repos : rien n'est enregistré avant", () => {
    const probe = new PadProbe();
    probe.feed([null], 0);
    expect(probe.phase).toBe('waiting');
    probe.feed([pad([0])], 16);
    expect(probe.phase).toBe('rest');
    probe.feed([pad()], 32);
    probe.feed([pad()], 32 + REST_MS - 1);
    expect(probe.phase).toBe('rest');
    probe.feed([pad()], 32 + REST_MS);
    expect(probe.phase).toBe('step');
    expect(probe.step?.position).toBe('bottom');
  });

  it('suit la manette qui a réveillé la sonde, même si une autre est branchée avant', () => {
    const probe = new PadProbe();
    const other = { ...pad(), id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)' };
    probe.feed([other, pad([2])], 0);
    expect(probe.padIndex).toBe(1);
  });

  it("relève le bouton de chaque position et l'instantané complet pendant l'appui", () => {
    const { probe, at } = probeAtRest();
    tap(at, pad([2]));
    tap(at, pad([1]));
    expect(probe.step?.position).toBe('left');
    const [bottom, right] = probe.fixture('snes-usb', '2026-11-11', 'test').steps;
    expect(bottom).toEqual({
      position: 'bottom',
      buttons: [2],
      axes: [],
      snapshot: { pressed: [2], axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1.2857] },
    });
    expect(right).toMatchObject({ position: 'right', buttons: [1] });
  });

  it("relève la croix sur l'axe « hat » avec sa valeur, même passée d'abord par une diagonale", () => {
    const { probe, at } = probeAtRest();
    PROBE_STEPS.slice(0, 10).forEach(() => probe.skip());
    expect(probe.step?.position).toBe('dpadUp');
    at(16, pad([], { 9: 1 })); // Haut-gauche, en passant.
    tap(at, pad([], { 9: -1 }));
    const up = probe.fixture('x', 'd', 'ua').steps.find((s) => s.position === 'dpadUp');
    expect(up).toMatchObject({ buttons: [], axes: [{ index: 9, value: -1 }] });
  });

  it('ignore le bruit des sticks sous le seuil', () => {
    const { probe, at } = probeAtRest();
    at(16, pad([], { 0: 0.1, 1: -0.15 }));
    at(RELEASE_MS + 16, pad([], { 0: 0.1, 1: -0.15 }));
    expect(probe.step?.position).toBe('bottom');
  });

  it("passer, revenir et recommencer (une position absente, une erreur, une autre manette)", () => {
    const { probe, at } = probeAtRest();
    tap(at, pad([2]));
    probe.skip();
    expect(probe.step?.position).toBe('left');
    probe.back();
    expect(probe.step?.position).toBe('right');
    expect(probe.fixture('x', 'd', 'ua').steps).toHaveLength(1);
    probe.skip();
    expect(probe.fixture('x', 'd', 'ua').steps[1]).toEqual({ position: 'right', skipped: true });
    probe.restart();
    expect(probe.phase).toBe('waiting');
  });

  it('exporte un JSON complet une fois toutes les étapes passées', () => {
    const { probe } = probeAtRest();
    PROBE_STEPS.forEach(() => probe.skip());
    expect(probe.phase).toBe('done');
    const fixture = probe.fixture('snes-usb', '2026-11-11', 'Chrome');
    expect(fixture).toMatchObject({
      format: 'tchou-padprobe/1',
      label: 'snes-usb',
      id: 'USB Gamepad (Vendor: 0079 Product: 0011)',
      mapping: '',
      buttonCount: 12,
      axisCount: 10,
      rest: { pressed: [], axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1.2857] },
      date: '2026-11-11',
      userAgent: 'Chrome',
    });
    expect(fixture.steps.map((s) => s.position)).toEqual(PROBE_STEPS.map((s) => s.position));
  });
});
