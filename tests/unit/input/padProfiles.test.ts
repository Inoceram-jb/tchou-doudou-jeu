import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PadFixture, PadSnapshot, ProbePosition } from '../../../src/debug/padProbe';
import { PadReader, type PadControl, type RawPad } from '../../../src/input/PadReader';
import { padProfile, type PadFamily } from '../../../src/input/padProfiles';

/** Relevés de la sonde (`?scene=padprobe`) sur les manettes de test. */
const FIXTURES_DIR = new URL('./fixtures/', import.meta.url);
const recorded: PadFixture[] = readdirSync(FIXTURES_DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(new URL(f, FIXTURES_DIR), 'utf8')) as PadFixture);

/** Contrôle attendu pour chaque position relevée ; les gâchettes ne servent pas (GDD §3.1). */
const CONTROL: Partial<Record<ProbePosition, PadControl>> = {
  bottom: 'A',
  right: 'B',
  left: 'X',
  top: 'Y',
  shoulderLeft: 'LB',
  shoulderRight: 'RB',
  view: 'VIEW',
  menu: 'MENU',
  dpadUp: 'DPAD_UP',
  dpadDown: 'DPAD_DOWN',
  dpadLeft: 'DPAD_LEFT',
  dpadRight: 'DPAD_RIGHT',
  stickLeft: 'STICK_LEFT',
  stickRight: 'STICK_RIGHT',
};

/** Indices de la disposition standard du W3C, par position. */
const STANDARD_INDEX: Partial<Record<ProbePosition, number>> = {
  bottom: 0,
  right: 1,
  left: 2,
  top: 3,
  shoulderLeft: 4,
  shoulderRight: 5,
  view: 8,
  menu: 9,
  dpadUp: 12,
  dpadDown: 13,
  dpadLeft: 14,
  dpadRight: 15,
};

/**
 * Relevé synthétique d'une manette en disposition standard (17 boutons, 4 axes), avec l'`id`
 * que Chrome lui donne : la SF30 Pro de test n'a pas encore été relevée en mode Switch.
 */
function standardFixture(label: string, id: string): PadFixture {
  const rest = { pressed: [], axes: [0, 0, 0, 0] };
  const steps = (Object.keys(CONTROL) as ProbePosition[]).map((position) => {
    const index = STANDARD_INDEX[position];
    const stick = position === 'stickLeft' ? -1 : position === 'stickRight' ? 1 : 0;
    const snapshot = { pressed: index === undefined ? [] : [index], axes: [stick, 0, 0, 0] };
    return { position, buttons: snapshot.pressed, axes: [], snapshot };
  });
  return {
    format: 'tchou-padprobe/1',
    label,
    id,
    mapping: 'standard',
    buttonCount: 17,
    axisCount: 4,
    rest,
    steps,
    date: '',
    userAgent: '',
  };
}

const FIXTURES: PadFixture[] = [
  ...recorded,
  standardFixture(
    'synthetique-switch-pro',
    'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)',
  ),
];

/** Famille attendue de chaque relevé : un relevé ajouté doit être rangé ici. */
const FAMILY: Readonly<Record<string, PadFamily>> = {
  'ps3-gamepad': 'playstation',
  // Manette USB façon Super Nintendo (puce générique 0079:0011) : boutons rouge, jaune, bleu,
  // vert ; traitée comme une Nintendo (11 novembre 2026).
  'usb-gamepad-standard': 'nintendo',
  // 8BitDo SF30 Pro en mode Windows (X-input) : Chrome ne donne ni vendor ni product, elle est
  // indiscernable d'une manette Xbox 360, donc symboles Xbox.
  'sf30-xinput': 'xbox',
  // La même en mode Android (Start + B) : 2dc8:6000, disposition non standard ; lettres en
  // position Nintendo et couleurs Super Famicom, comme la manette USB.
  'sf30-android': 'nintendo',
  'synthetique-switch-pro': 'nintendo',
};

const raw = (s: PadSnapshot, buttonCount: number): RawPad => ({
  buttons: Array.from({ length: buttonCount }, (_, i) => ({ pressed: s.pressed.includes(i) })),
  axes: s.axes,
});

const profileOf = (f: PadFixture) =>
  padProfile({ id: f.id, mapping: f.mapping, axes: f.rest.axes });

it('les relevés réels sont dans le dossier des fixtures', () => {
  expect(recorded.map((f) => f.label).sort()).toEqual([
    'ps3-gamepad',
    'sf30-android',
    'sf30-xinput',
    'usb-gamepad-standard',
  ]);
});

describe.each(FIXTURES.map((f) => [f.label, f] as const))('manette « %s »', (label, fixture) => {
  it('famille reconnue par son id', () => {
    expect(FAMILY[label], `famille attendue de « ${label} » à ranger dans FAMILY`).toBeDefined();
    expect(profileOf(fixture).family).toBe(FAMILY[label]);
  });

  it("au repos, rien n'est enfoncé (axe « hat » ou gâchette qui ne reposent pas à 0)", () => {
    const reader = new PadReader(profileOf(fixture).layout);
    expect([...reader.read(raw(fixture.rest, fixture.buttonCount))]).toEqual([]);
  });

  const positions = fixture.steps.flatMap((step) => {
    const control = CONTROL[step.position];
    return step.skipped || !control ? [] : [[step.position, control, step.snapshot] as const];
  });
  it.each(positions)('%s se lit %s, et rien d’autre', (_position, control, snapshot) => {
    const reader = new PadReader(profileOf(fixture).layout);
    reader.read(raw(fixture.rest, fixture.buttonCount));
    expect([...reader.read(raw(snapshot, fixture.buttonCount))]).toEqual([control]);
  });
});

describe('padProfile : famille par id (Chrome : « … Vendor: xxxx Product: yyyy) »)', () => {
  it.each([
    ['Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', 'xbox'],
    ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'playstation'],
    ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', 'playstation'],
    ['Joy-Con L+R (STANDARD GAMEPAD Vendor: 057e Product: 200e)', 'nintendo'],
    ['Manette simulée (STANDARD GAMEPAD)', 'generic'],
    // Seule la SF30 Pro (2dc8:6000) est relevée : une autre 8BitDo reste générique.
    ['8BitDo autre (Vendor: 2dc8 Product: 3106)', 'generic'],
  ] as const)('%s : %s', (id, family) => {
    expect(padProfile({ id, mapping: 'standard', axes: [0, 0, 0, 0] }).family).toBe(family);
  });
});

describe('manette inconnue, disposition non standard', () => {
  const unknown = (axes: number[]) =>
    new PadReader(
      padProfile({ id: 'Inconnue (Vendor: 1234 Product: 5678)', mapping: '', axes }).layout,
    );
  const pad = (pressed: number[], axes: number[]): RawPad => ({
    buttons: Array.from({ length: 12 }, (_, i) => ({ pressed: pressed.includes(i) })),
    axes,
  });
  const HAT = [0, 0, 0, 0, 0, 0, 0, 0, 0];

  it('boutons de face dans l’ordre DirectInput, du haut dans le sens des aiguilles', () => {
    const reader = unknown([...HAT, 9 / 7]);
    expect([0, 1, 2, 3].map((i) => [...reader.read(pad([i], [...HAT, 9 / 7]))])).toEqual([
      ['Y'],
      ['B'],
      ['A'],
      ['X'],
    ]);
  });

  it.each([
    [-1, ['DPAD_UP']],
    [-5 / 7, ['DPAD_UP', 'DPAD_RIGHT']],
    [-3 / 7, ['DPAD_RIGHT']],
    [-1 / 7, ['DPAD_DOWN', 'DPAD_RIGHT']],
    [1 / 7, ['DPAD_DOWN']],
    [3 / 7, ['DPAD_DOWN', 'DPAD_LEFT']],
    [5 / 7, ['DPAD_LEFT']],
    [1, ['DPAD_UP', 'DPAD_LEFT']],
    [9 / 7, []],
    [0, []],
  ])('croix sur l’axe « hat » 9 : %f donne %j', (value, controls) => {
    const reader = unknown([...HAT, 9 / 7]);
    expect([...reader.read(pad([], [...HAT, value]))].sort()).toEqual([...controls].sort());
  });

  it('sans axe « hat », la croix sur les axes 0 et 1 (et pas de stick en double)', () => {
    const reader = unknown([0, 0]);
    expect([...reader.read(pad([], [-1, 0]))]).toEqual(['DPAD_LEFT']);
    expect([...reader.read(pad([], [0, 1]))]).toEqual(['DPAD_DOWN']);
    expect([...reader.read(pad([], [1, -1]))].sort()).toEqual(['DPAD_RIGHT', 'DPAD_UP']);
    expect([...reader.read(pad([], [0.3, 0]))]).toEqual([]);
    // 9 axes (0 à 8) : pas d'axe « hat » 9, la croix reste sur les axes 0 et 1.
    expect([...unknown(HAT).read(pad([], [-1, ...HAT.slice(1)]))]).toEqual(['DPAD_LEFT']);
  });
});
