import type { Action } from './actions';
import {
  assignControl,
  bindableActions,
  KEYBOARD_DEFAULTS,
  PAD_DEFAULTS,
  type ControlMap,
  type DeviceDefaults,
} from './bindingConfig';

/**
 * Réglages des touches de J1 dans la sauvegarde (`settings.bindings`, schéma v3) : les choix du
 * clavier, et ceux de chaque manette par sa clé (`padKey`), avec ses symboles.
 */

/** Symboles du HUD pour une manette : ceux de sa famille détectée, ou ceux choisis par le parent. */
export const GLYPH_CHOICES = ['auto', 'xbox', 'playstation', 'nintendo', 'generic'] as const;
export type GlyphChoice = (typeof GLYPH_CHOICES)[number];

export interface PadSettings {
  readonly controls: ControlMap;
  readonly glyphs: GlyphChoice;
}

export interface BindingsSettings {
  readonly keyboard: ControlMap;
  readonly pads: Readonly<Record<string, PadSettings>>;
}

export const DEFAULT_BINDINGS: BindingsSettings = Object.freeze({ keyboard: {}, pads: {} });
const DEFAULT_PAD: PadSettings = Object.freeze({ controls: {}, glyphs: 'auto' });

/** Manettes gardées au plus (une nouvelle chasse la plus ancienne). */
const MAX_PADS = 16;
const MAX_KEY_LENGTH = 80;

export const padSettings = (s: BindingsSettings, key: string): PadSettings =>
  s.pads[key] ?? DEFAULT_PAD;

export function setKeyboardControl(
  s: BindingsSettings,
  action: Action,
  control: string,
): BindingsSettings {
  return { ...s, keyboard: assignControl(KEYBOARD_DEFAULTS, s.keyboard, action, control) };
}

export function setPadControl(
  s: BindingsSettings,
  key: string,
  action: Action,
  control: string,
): BindingsSettings {
  const pad = padSettings(s, key);
  return withPad(s, key, {
    ...pad,
    controls: assignControl(PAD_DEFAULTS, pad.controls, action, control),
  });
}

export function setPadGlyphs(
  s: BindingsSettings,
  key: string,
  glyphs: GlyphChoice,
): BindingsSettings {
  return withPad(s, key, { ...padSettings(s, key), glyphs });
}

/** Une manette revenue aux défauts n'est plus gardée. */
function withPad(s: BindingsSettings, key: string, pad: PadSettings): BindingsSettings {
  const others = Object.entries(s.pads).filter(([k]) => k !== key);
  const kept = isDefaultPad(pad) ? others : [...others.slice(-(MAX_PADS - 1)), [key, pad] as const];
  return { ...s, pads: Object.fromEntries(kept) };
}

const isDefaultPad = (pad: PadSettings): boolean =>
  pad.glyphs === 'auto' && Object.keys(pad.controls).length === 0;

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Raw => (isObject(v) ? v : {});

/**
 * Lecture prudente : un choix invalide est oublié. Les choix sont rejoués un à un par
 * `assignControl` : le résultat est cohérent (jamais deux actions sur un même contrôle).
 */
export function sanitizeBindings(raw: unknown): BindingsSettings {
  const r = obj(raw);
  const pads: Record<string, PadSettings> = {};
  for (const [key, value] of Object.entries(obj(r.pads))) {
    if (Object.keys(pads).length >= MAX_PADS) break;
    if (key.trim() === '' || key.length > MAX_KEY_LENGTH) continue;
    const p = obj(value);
    const glyphs = GLYPH_CHOICES.includes(p.glyphs as GlyphChoice)
      ? (p.glyphs as GlyphChoice)
      : 'auto';
    const pad: PadSettings = { controls: controlMap(PAD_DEFAULTS, p.controls), glyphs };
    if (!isDefaultPad(pad)) pads[key] = pad;
  }
  return { keyboard: controlMap(KEYBOARD_DEFAULTS, r.keyboard), pads };
}

function controlMap(device: DeviceDefaults, raw: unknown): ControlMap {
  const choices = obj(raw);
  let map: ControlMap = {};
  for (const action of bindableActions(device)) {
    const control = choices[action];
    if (typeof control === 'string') map = assignControl(device, map, action, control);
  }
  return map;
}
