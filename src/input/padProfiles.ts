/**
 * Profils de manettes (addendum 0.2 §6, C1) : la **famille** (symboles du HUD) se lit dans
 * `gamepad.id`, la **disposition** (indice de chaque bouton, par position) dans `gamepad.mapping`
 * ou, pour une manette non standard, dans une table par vendor:product. Les noms des contrôles
 * sont des positions, en vocabulaire Xbox : A = bouton du bas, B = droite, X = gauche, Y = haut.
 * Relevés des vraies manettes : `tests/unit/input/fixtures/` (sonde `?scene=padprobe`).
 */

export type PadFamily = 'xbox' | 'playstation' | 'nintendo' | 'generic';

export const PAD_BUTTONS = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'VIEW',
  'MENU',
  'LS',
  'RS',
  'GUIDE',
] as const;
export type PadButton = (typeof PAD_BUTTONS)[number];

/** Où la manette met sa croix : quatre boutons, un axe « hat » (8 directions), ou deux axes. */
export type DpadSource =
  | {
      readonly kind: 'buttons';
      readonly up: number;
      readonly down: number;
      readonly left: number;
      readonly right: number;
    }
  | { readonly kind: 'hat'; readonly axis: number }
  | { readonly kind: 'axes'; readonly x: number; readonly y: number };

export interface PadLayout {
  /** Indice brut de chaque bouton ; un bouton absent n'est jamais enfoncé. */
  readonly buttons: Readonly<Partial<Record<PadButton, number>>>;
  readonly dpad: DpadSource;
  /** Axe horizontal du stick gauche ; `null` sans stick (croix sur les axes 0 et 1). */
  readonly stickX: number | null;
}

export interface PadProfile {
  readonly family: PadFamily;
  readonly layout: PadLayout;
}

/** Ce que le profil lit d'une manette (sous-ensemble de `Gamepad`). */
export interface PadIdentity {
  readonly id: string;
  readonly mapping: string;
  readonly axes: readonly unknown[];
}

/** Disposition « standard » du W3C (Chrome la donne aux manettes qu'il connaît). */
export const STANDARD_LAYOUT: PadLayout = {
  buttons: {
    A: 0,
    B: 1,
    X: 2,
    Y: 3,
    LB: 4,
    RB: 5,
    LT: 6,
    RT: 7,
    VIEW: 8,
    MENU: 9,
    LS: 10,
    RS: 11,
    GUIDE: 16,
  },
  dpad: { kind: 'buttons', up: 12, down: 13, left: 14, right: 15 },
  stickX: 0,
};

/**
 * DualShock 3 de test (« PS3 GamePad », 054c:0268, sans disposition standard) : ordre du rapport
 * HID de la PS3 (Select, L3, R3, Start, croix, L2, R2, L1, R1, △ ○ ✕ □), relevé position par
 * position (`pad-ps3-gamepad.json`).
 */
const DUALSHOCK3_HID: PadLayout = {
  buttons: { VIEW: 0, MENU: 3, LT: 8, RT: 9, LB: 10, RB: 11, Y: 12, B: 13, A: 14, X: 15 },
  dpad: { kind: 'buttons', up: 4, right: 5, down: 6, left: 7 },
  stickX: 0,
};

/**
 * Manette inconnue sans disposition standard : boutons de face dans l'ordre DirectInput le plus
 * courant (du haut, dans le sens des aiguilles d'une montre : 1 haut, 2 droite, 3 bas, 4 gauche),
 * croix sur l'axe « hat » (Chrome sous Windows le met en 9, d'après l'usage HID 0x39) ou, faute de
 * cet axe, sur les axes 0 et 1 (manettes sans stick). Une supposition : chaque manette relevée qui
 * s'en écarte reçoit sa table dans `KNOWN_LAYOUTS`.
 */
const HAT_AXIS = 9;
const GENERIC_BUTTONS: PadLayout['buttons'] = {
  Y: 0,
  B: 1,
  A: 2,
  X: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  VIEW: 8,
  MENU: 9,
  LS: 10,
  RS: 11,
};
const GENERIC_HAT: PadLayout = {
  buttons: GENERIC_BUTTONS,
  dpad: { kind: 'hat', axis: HAT_AXIS },
  stickX: 0,
};
const GENERIC_AXES: PadLayout = {
  buttons: GENERIC_BUTTONS,
  dpad: { kind: 'axes', x: 0, y: 1 },
  stickX: null,
};

/**
 * 8BitDo SF30 Pro de test en mode Android (Start + B ; « 8Bitdo SF30 Pro », 2dc8:6000, sans
 * disposition standard) : A (droite) 0, B (bas) 1, X (haut) 3, Y (gauche) 4, L 6, R 7, L2 8,
 * R2 9, Select 10, Start 11 ; croix sur l'axe « hat » (`pad-sf30-android.json`).
 */
const SF30_ANDROID: PadLayout = {
  buttons: { A: 1, B: 0, X: 4, Y: 3, LB: 6, RB: 7, LT: 8, RT: 9, VIEW: 10, MENU: 11 },
  dpad: { kind: 'hat', axis: HAT_AXIS },
  stickX: 0,
};

/** Dispositions des manettes non standard relevées, par vendor:product. */
const KNOWN_LAYOUTS: Readonly<Record<string, PadLayout>> = {
  '054c:0268': DUALSHOCK3_HID,
  '2dc8:6000': SF30_ANDROID,
};

const VENDOR_FAMILY: Readonly<Record<string, PadFamily>> = {
  '045e': 'xbox',
  '054c': 'playstation',
  '057e': 'nintendo',
};

/**
 * Manettes reconnues par vendor:product. 0079:0011 : puce générique (DragonRise) de la manette
 * USB façon Super Nintendo de test, boutons rouge, jaune, bleu, vert (décision du 11 novembre 2026).
 * 2dc8:6000 : 8BitDo SF30 Pro en mode Android, mêmes lettres et couleurs.
 */
const KNOWN_FAMILIES: Readonly<Record<string, PadFamily>> = {
  '0079:0011': 'nintendo',
  '2dc8:6000': 'nintendo',
};

/** « … (… Vendor: 054c Product: 0268) » (Chrome) → `{ vendor: '054c', product: '0268' }`. */
export function vendorProduct(id: string): { vendor: string; product: string } | null {
  const match = /Vendor: ([0-9a-f]{4}) Product: ([0-9a-f]{4})/i.exec(id);
  if (!match) return null;
  const [, vendor = '', product = ''] = match;
  return { vendor: vendor.toLowerCase(), product: product.toLowerCase() };
}

function familyOf(id: string): PadFamily {
  if (/xinput/i.test(id)) return 'xbox';
  const vp = vendorProduct(id);
  if (!vp) return 'generic';
  return KNOWN_FAMILIES[`${vp.vendor}:${vp.product}`] ?? VENDOR_FAMILY[vp.vendor] ?? 'generic';
}

function layoutOf(pad: PadIdentity): PadLayout {
  if (pad.mapping === 'standard') return STANDARD_LAYOUT;
  const vp = vendorProduct(pad.id);
  const known = vp ? KNOWN_LAYOUTS[`${vp.vendor}:${vp.product}`] : undefined;
  return known ?? (pad.axes.length > HAT_AXIS ? GENERIC_HAT : GENERIC_AXES);
}

export function padProfile(pad: PadIdentity): PadProfile {
  return { family: familyOf(pad.id), layout: layoutOf(pad) };
}

/** Directions de la croix, en masque de bits (lecture sans allocation). */
export const DPAD_UP = 1;
export const DPAD_RIGHT = 2;
export const DPAD_DOWN = 4;
export const DPAD_LEFT = 8;

/** Huit crans de l'axe « hat », de −1 (haut) à +1 (haut-gauche), par pas de 2/7 ; repos au-delà. */
const HAT_DIRECTIONS = [
  DPAD_UP,
  DPAD_UP | DPAD_RIGHT,
  DPAD_RIGHT,
  DPAD_DOWN | DPAD_RIGHT,
  DPAD_DOWN,
  DPAD_DOWN | DPAD_LEFT,
  DPAD_LEFT,
  DPAD_UP | DPAD_LEFT,
] as const;
const HAT_STEP = 2 / 7;

/** Directions lues sur un axe « hat » (0 au repos, ou pour une valeur entre deux crans). */
export function hatDirections(value: number | undefined): number {
  if (value === undefined) return 0;
  const notch = Math.round((value + 1) / HAT_STEP);
  if (notch < 0 || notch >= HAT_DIRECTIONS.length) return 0;
  if (Math.abs(value - (notch * HAT_STEP - 1)) > 0.1) return 0;
  return HAT_DIRECTIONS[notch] ?? 0;
}

/** Croix sur deux axes : enfoncée au-delà de la moitié de la course. */
const AXIS_DPAD = 0.5;

export function axesDirections(x: number | undefined, y: number | undefined): number {
  const h = x ?? 0;
  const v = y ?? 0;
  return (
    (v <= -AXIS_DPAD ? DPAD_UP : 0) |
    (v >= AXIS_DPAD ? DPAD_DOWN : 0) |
    (h <= -AXIS_DPAD ? DPAD_LEFT : 0) |
    (h >= AXIS_DPAD ? DPAD_RIGHT : 0)
  );
}
