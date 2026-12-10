/** Un geste fini : un toucher (avec ce que le doigt touchait) ou un glissé d'un pas. */
export type TrackedGesture<T> =
  | { readonly kind: 'tap'; readonly payload: T }
  | { readonly kind: 'swipe'; readonly dir: 1 | -1 };

/** `repeat` : un glissé par pas parcouru (la plaque) ; `once` : un par geste (une page). */
export type SwipeMode = 'repeat' | 'once' | 'none';

/** Au-delà, le doigt a bougé : ce n'est plus un toucher (px CSS). */
const TAP_SLOP_PX = 16;

interface Finger<T> {
  readonly x0: number;
  readonly y0: number;
  readonly mode: SwipeMode;
  readonly step: number;
  readonly payload: T;
  /** Abscisse du dernier pas compté. */
  anchor: number;
  moved: boolean;
  swiped: boolean;
}

/**
 * Toucher ou glisser (addendum 0.8 C), logique pure : chaque doigt est suivi par son identifiant.
 * Levé sur place, c'est un toucher ; glissé de `step` px à l'horizontale, c'est un glissé dans le
 * sens du doigt (puis un autre à chaque pas en mode `repeat`) ; un doigt qui a bougé ne touche plus.
 */
export class SwipeTracker<T> {
  private readonly fingers = new Map<number, Finger<T>>();

  down(id: number, x: number, y: number, mode: SwipeMode, step: number, payload: T): void {
    this.fingers.set(id, {
      x0: x,
      y0: y,
      mode,
      step,
      payload,
      anchor: x,
      moved: false,
      swiped: false,
    });
  }

  move(id: number, x: number, y: number, out: TrackedGesture<T>[]): void {
    const f = this.fingers.get(id);
    if (!f) return;
    if (Math.hypot(x - f.x0, y - f.y0) > TAP_SLOP_PX) f.moved = true;
    if (f.mode === 'none' || (f.mode === 'once' && f.swiped)) return;
    while (Math.abs(x - f.anchor) >= f.step) {
      const dir = x > f.anchor ? 1 : -1;
      out.push({ kind: 'swipe', dir });
      f.swiped = true;
      if (f.mode === 'once') return;
      f.anchor += dir * f.step;
    }
  }

  up(id: number, x: number, y: number, out: TrackedGesture<T>[]): void {
    this.move(id, x, y, out);
    const f = this.fingers.get(id);
    this.fingers.delete(id);
    if (f && !f.moved && !f.swiped) out.push({ kind: 'tap', payload: f.payload });
  }

  cancel(id: number): void {
    this.fingers.delete(id);
  }

  /** Tous les doigts oubliés, sans geste (page cachée). */
  cancelAll(): void {
    this.fingers.clear();
  }
}
