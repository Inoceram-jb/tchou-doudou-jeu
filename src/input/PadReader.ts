import {
  axesDirections,
  DPAD_DOWN,
  DPAD_LEFT,
  DPAD_RIGHT,
  DPAD_UP,
  hatDirections,
  PAD_BUTTONS,
  STANDARD_LAYOUT,
  type PadButton,
  type PadLayout,
} from './padProfiles';

/**
 * Lit l'état brut d'une manette (Gamepad API) selon sa disposition (`padProfiles`) et le
 * traduit en contrôles nommés par position. Le stick gauche est lu de façon **digitale**
 * (GDD §3.1) : enfoncé à |x| ≥ 0,6, relâché seulement sous 0,4 (hystérésis, pas de rebond).
 */
export interface RawPad {
  readonly buttons: readonly { readonly pressed: boolean }[];
  readonly axes: readonly number[];
}

export type PadControl =
  | PadButton
  | 'DPAD_UP'
  | 'DPAD_DOWN'
  | 'DPAD_LEFT'
  | 'DPAD_RIGHT'
  | 'STICK_LEFT'
  | 'STICK_RIGHT'
  /** Bouton brut qu'aucune position ne nomme : réglable au menu parent (addendum 0.2 §7). */
  | `BTN${number}`;

const pressed = (raw: RawPad, index: number): boolean => raw.buttons[index]?.pressed === true;

export const STICK_PRESS = 0.6;
export const STICK_RELEASE = 0.4;

/** Boutons bruts lus au plus (indices 0 à 31). */
const RAW_BUTTONS = 32;
const RAW_NAMES: readonly PadControl[] = Array.from(
  { length: RAW_BUTTONS },
  (_, i) => `BTN${i}` as const,
);

/** Indices que la disposition ne nomme pas (ni bouton de position, ni croix en boutons). */
function unnamedIndices(layout: PadLayout): number[] {
  const named = new Set<number>(Object.values(layout.buttons));
  const d = layout.dpad;
  if (d.kind === 'buttons') for (const i of [d.up, d.down, d.left, d.right]) named.add(i);
  return RAW_NAMES.map((_, i) => i).filter((i) => !named.has(i));
}

export class PadReader {
  private readonly down = new Set<PadControl>();
  private readonly unnamed: readonly number[];
  private stickLeft = false;
  private stickRight = false;

  constructor(private readonly layout: PadLayout = STANDARD_LAYOUT) {
    this.unnamed = unnamedIndices(layout);
  }

  /** Renvoie l'ensemble (réutilisé) des contrôles enfoncés. */
  read(raw: RawPad): ReadonlySet<PadControl> {
    this.down.clear();
    for (const name of PAD_BUTTONS) {
      const index = this.layout.buttons[name];
      if (index !== undefined && raw.buttons[index]?.pressed) this.down.add(name);
    }
    for (const index of this.unnamed) {
      if (pressed(raw, index)) this.down.add(RAW_NAMES[index] as PadControl);
    }
    const dpad = this.dpad(raw);
    if (dpad & DPAD_UP) this.down.add('DPAD_UP');
    if (dpad & DPAD_DOWN) this.down.add('DPAD_DOWN');
    if (dpad & DPAD_LEFT) this.down.add('DPAD_LEFT');
    if (dpad & DPAD_RIGHT) this.down.add('DPAD_RIGHT');
    this.readStick(raw);
    return this.down;
  }

  private dpad(raw: RawPad): number {
    const d = this.layout.dpad;
    switch (d.kind) {
      case 'buttons':
        return (
          (pressed(raw, d.up) ? DPAD_UP : 0) |
          (pressed(raw, d.down) ? DPAD_DOWN : 0) |
          (pressed(raw, d.left) ? DPAD_LEFT : 0) |
          (pressed(raw, d.right) ? DPAD_RIGHT : 0)
        );
      case 'hat':
        return hatDirections(raw.axes[d.axis]);
      case 'axes':
        return axesDirections(raw.axes[d.x], raw.axes[d.y]);
    }
  }

  private readStick(raw: RawPad): void {
    if (this.layout.stickX === null) return;
    const x = raw.axes[this.layout.stickX] ?? 0;
    this.stickLeft = this.stickLeft ? x < -STICK_RELEASE : x <= -STICK_PRESS;
    this.stickRight = this.stickRight ? x > STICK_RELEASE : x >= STICK_PRESS;
    if (this.stickLeft) this.down.add('STICK_LEFT');
    if (this.stickRight) this.down.add('STICK_RIGHT');
  }
}
