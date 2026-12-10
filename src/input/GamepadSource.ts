import { padKey } from './bindingConfig';
import { PadReader, type PadControl } from './PadReader';
import { padProfile, type PadFamily, type PadProfile } from './padProfiles';

const MAX_PADS = 4;

/** Manette lue à un indice : son profil (recalculé si une autre y est branchée) et son lecteur. */
interface PadSlot {
  readonly id: string;
  readonly mapping: string;
  /** Clé de ses réglages de touches (`padKey`). */
  readonly key: string;
  readonly profile: PadProfile;
  readonly reader: PadReader;
}

/**
 * Manettes (Gamepad API, interrogée à chaque pas logique), chacune lue selon son profil
 * (`padProfiles`). Le navigateur n'expose une manette qu'après un premier appui sur l'un de
 * ses boutons.
 */
export class GamepadSource {
  private readonly slots: (PadSlot | null)[] = new Array(MAX_PADS).fill(null);
  private readonly downByPad: (ReadonlySet<PadControl> | null)[] = new Array(MAX_PADS).fill(null);
  readonly connected = new Set<number>();

  poll(): void {
    this.connected.clear();
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    for (let i = 0; i < MAX_PADS; i++) {
      const pad = pads[i];
      if (!pad || !pad.connected) {
        this.downByPad[i] = null;
        continue;
      }
      this.connected.add(i);
      this.downByPad[i] = this.slotFor(i, pad).reader.read(pad);
    }
  }

  /** Contrôles enfoncés sur la manette `index` au dernier `poll()` (vide si absente). */
  down(index: number): ReadonlySet<string> {
    return this.downByPad[index] ?? EMPTY;
  }

  /** Famille de la manette `index` (symboles du HUD) ; `null` si absente au dernier `poll()`. */
  family(index: number): PadFamily | null {
    return this.connected.has(index) ? (this.slots[index]?.profile.family ?? null) : null;
  }

  /** Clé des réglages de la manette `index` ; `null` si absente au dernier `poll()`. */
  key(index: number): string | null {
    return this.connected.has(index) ? (this.slots[index]?.key ?? null) : null;
  }

  /** Nom que le navigateur donne à la manette `index` (menu parent) ; `null` si absente. */
  name(index: number): string | null {
    return this.connected.has(index) ? (this.slots[index]?.id ?? null) : null;
  }

  private slotFor(index: number, pad: Gamepad): PadSlot {
    const slot = this.slots[index];
    if (slot && slot.id === pad.id && slot.mapping === pad.mapping) return slot;
    const profile = padProfile(pad);
    const fresh = {
      id: pad.id,
      mapping: pad.mapping,
      key: padKey(pad.id),
      profile,
      reader: new PadReader(profile.layout),
    };
    this.slots[index] = fresh;
    return fresh;
  }
}

const EMPTY: ReadonlySet<string> = new Set();
