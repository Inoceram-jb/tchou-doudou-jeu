/** Un clic, en coordonnées normalisées de l'écran (−1 à 1, y vers le haut, comme Three). */
export interface Click {
  readonly x: number;
  readonly y: number;
  /** Taille d'un pixel de l'écran dans ces coordonnées (zone du curseur). */
  readonly pixelX: number;
  readonly pixelY: number;
}

/** Au plus quelques clics en attente (un clic frénétique ne s'accumule pas). */
export const MAX_PENDING = 4;

/** Le point de l'écran sous le pointeur, `null` si l'élément n'a pas de taille. */
export function clickOn(e: { clientX: number; clientY: number }, el: Element): Click | null {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;
  return {
    x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
    y: -(((e.clientY - rect.top) / rect.height) * 2 - 1),
    pixelX: 2 / rect.width,
    pixelY: 2 / rect.height,
  };
}

/** Met un clic en file, en oubliant le plus ancien au-delà de `MAX_PENDING`. */
export function queueClick(pending: Click[], click: Click | null): void {
  if (!click) return;
  if (pending.length >= MAX_PENDING) pending.shift();
  pending.push(click);
}

/**
 * Souris du copilote (GDD §11 : « toucher le monde »). Les clics gauches sur le canvas sont
 * mis en file et lus à chaque image. Le HUD de l'enfant laisse passer les clics
 * (`pointer-events: none`), sauf ses boutons (haut-parleur, menu parent).
 */
export class MouseSource {
  private readonly pending: Click[] = [];

  private readonly onPointerDown = (e: PointerEvent): void => {
    // Le doigt est à J1 (`TouchSource`).
    if (e.button !== 0 || e.pointerType !== 'mouse') return;
    queueClick(this.pending, clickOn(e, this.canvas));
  };

  constructor(private readonly canvas: HTMLElement) {
    canvas.addEventListener('pointerdown', this.onPointerDown);
  }

  /** Clics depuis le dernier appel (le tableau est vidé). */
  take(out: Click[]): Click[] {
    out.length = 0;
    out.push(...this.pending);
    this.pending.length = 0;
    return out;
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
  }
}
