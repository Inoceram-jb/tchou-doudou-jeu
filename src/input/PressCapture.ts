/** Un appui pris par la capture : la manette (indice) et son contrôle (nom de `PadReader`). */
export interface CapturedPress {
  readonly pad: number;
  readonly control: string;
}

/** Reçoit chaque nouvel appui ; renvoie vrai s'il le prend (faux : on continue d'écouter). */
export type CaptureListener = (press: CapturedPress) => boolean;

/**
 * « Appuie sur… » au menu parent (addendum 0.2 §7) : le prochain appui de manette, en front
 * montant. Le bouton déjà tenu au départ (A qui a lancé la capture) ne compte pas ; une manette
 * qui apparaît en cours de route (le navigateur la montre à son premier appui), si. Une fois
 * l'appui pris, la capture reste active jusqu'à son relâchement : il ne fait rien d'autre.
 */
export class PressCapture {
  private listener: CaptureListener | null = null;
  private held: CapturedPress | null = null;
  private primed = false;
  private readonly previous = new Map<number, Set<string>>();

  get active(): boolean {
    return this.listener !== null || this.held !== null;
  }

  start(listener: CaptureListener): void {
    this.listener = listener;
    this.held = null;
    this.primed = false;
    this.previous.clear();
  }

  cancel(): void {
    this.listener = null;
  }

  /** À chaque pas logique : les manettes permises et leurs contrôles enfoncés. */
  observe(pads: Iterable<number>, down: (pad: number) => ReadonlySet<string>): void {
    if (this.held) {
      if (!down(this.held.pad).has(this.held.control)) this.held = null;
      return;
    }
    if (!this.listener) return;
    for (const pad of pads) {
      const now = down(pad);
      if (this.primed && this.take(pad, now)) return;
      this.previous.set(pad, new Set(now));
    }
    this.primed = true;
  }

  private take(pad: number, now: ReadonlySet<string>): boolean {
    const before = this.previous.get(pad);
    for (const control of now) {
      if (before?.has(control) || !this.listener?.({ pad, control })) continue;
      this.listener = null;
      this.held = { pad, control };
      return true;
    }
    return false;
  }
}
