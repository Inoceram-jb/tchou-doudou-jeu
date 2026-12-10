import type { StickerId } from './catalog';

/** Addendum 0.3 §6 : la notification dure deux secondes au plus… */
export const TOAST_SECONDS = 2;
/** … et quelques secondes séparent deux notifications. */
export const TOAST_GAP = 3;
/** Tolérance des sommes de pas (0,1 × 20 ≠ 2 en flottants). */
const EPSILON = 1e-6;

/** Ce qui change à l'écran : un autocollant apparaît, ou s'en va. */
export type ToastChange = { readonly show: StickerId } | { readonly hide: StickerId };

/**
 * File des notifications d'autocollants (logique pure) : une à la fois, `TOAST_SECONDS` chacune,
 * `TOAST_GAP` entre deux. Elle ne démarre que sur la voie (`allowed` : ni dépôt, ni menu parent,
 * ni fondu) et au calme (`quiet` : ni moment d'éveil, ni comptage en gare, ni cinématique).
 * Quitter la voie la cache aussitôt ; l'autocollant revient alors en tête de file.
 */
export class StickerToastQueue {
  private readonly waiting: StickerId[] = [];
  private current: StickerId | null = null;
  private elapsed = 0;
  private gap = 0;

  get showing(): StickerId | null {
    return this.current;
  }

  push(ids: readonly StickerId[]): void {
    for (const id of ids) {
      if (id !== this.current && !this.waiting.includes(id)) this.waiting.push(id);
    }
  }

  update(dt: number, allowed: boolean, quiet: boolean): ToastChange | null {
    const shown = this.current;
    if (shown !== null) {
      this.elapsed += dt;
      if (allowed && this.elapsed < TOAST_SECONDS - EPSILON) return null;
      if (!allowed) this.waiting.unshift(shown);
      this.current = null;
      this.gap = TOAST_GAP;
      return { hide: shown };
    }
    this.gap -= dt;
    if (this.gap > EPSILON || !allowed || !quiet) return null;
    const next = this.waiting.shift();
    if (next === undefined) return null;
    this.current = next;
    this.elapsed = 0;
    return { show: next };
  }
}
