import { NOTCH_CHANGE_MS, type Notch } from '../train/SpeedController';

/** Contrôle virtuel du doigt que le levier enfonce le temps d'un pas (`P1_TOUCH`). */
export type LeverControl = 'T_ACCELERATE' | 'T_BRAKE';

/**
 * Intervalle entre deux appuis du levier : un peu plus que `NOTCH_CHANGE_MS`, car l'appui part au
 * pas logique suivant (jusqu'à 1/60 s plus tard) et le précédent a pu partir en retard : à 250 ms
 * pile, le `RateLimiter` en refuserait un sur deux.
 */
export const LEVER_TAP_MS = NOTCH_CHANGE_MS + 50;
/** Appuis sans effet avant de renoncer (recul interdit, train qui ne répond pas). */
const MAX_MISSES = 2;

/**
 * Le levier à 5 crans (addendum 0.8 §1, §3) : le doigt vise un cran, qui s'affiche tout de suite ;
 * le levier appuie ensuite sur avancer ou freiner, un cran à la fois, jusqu'à ce que le train y
 * soit (l'inertie adoucit). Il produit les mêmes actions qu'une manette : session, relance et fin
 * douce ne changent pas. Logique pure : le cran du train et le temps sont fournis par l'appelant.
 */
export class NotchLever {
  private aimed: Notch | null = null;
  private lastTapMs = Number.NEGATIVE_INFINITY;
  private notchAtTap: Notch | null = null;
  private misses = 0;
  private touched = false;

  /** Le doigt vise ce cran. */
  aim(notch: Notch): void {
    this.aimed = notch;
    this.misses = 0;
    this.notchAtTap = null;
    this.touched = true;
  }

  /** Oublie le cran visé (manette reprise, dépôt) : le levier suit de nouveau le train. */
  release(): void {
    this.aimed = null;
  }

  /** Le levier a-t-il déjà été touché ? (la main d'aide se retire) */
  get used(): boolean {
    return this.touched;
  }

  /** Cran montré : celui que vise le doigt, sinon celui du train. */
  shown(actual: Notch): Notch {
    return this.aimed ?? actual;
  }

  /** À chaque image : le contrôle à enfoncer pour rapprocher le train du cran visé, ou `null`. */
  step(actual: Notch, nowMs: number): LeverControl | null {
    if (this.aimed === null) return null;
    if (actual === this.aimed) {
      this.aimed = null;
      return null;
    }
    if (nowMs - this.lastTapMs < LEVER_TAP_MS) return null;
    if (this.notchAtTap === actual && ++this.misses >= MAX_MISSES) {
      this.aimed = null;
      return null;
    }
    if (this.notchAtTap !== actual) this.misses = 0;
    this.notchAtTap = actual;
    this.lastTapMs = nowMs;
    return this.aimed > actual ? 'T_ACCELERATE' : 'T_BRAKE';
  }
}

/** Durée de la main d'aide (ms) si l'enfant ne touche pas le levier. */
export const HAND_MS = 12_000;

/**
 * La main 👆 (addendum 0.8 §1) : au premier départ au doigt de la partie, elle montre qu'on
 * glisse le levier ; elle se retire dès qu'il est touché, ou après `HAND_MS`.
 */
export class LeverHand {
  private since: number | null = null;
  /** `null` avant le premier appel : parti dès le lancement (`?autodrive`), pas un départ. */
  private wasStarted: boolean | null = null;

  /**
   * `started` : l'enfant a avancé ou freiné depuis le dépôt (`InputRouting.started`) ; la main
   * part de son passage à vrai. `used` : le levier a été touché. Vrai : la main se montre.
   */
  update(touch: boolean, started: boolean, used: boolean, nowMs: number): boolean {
    if (this.since === null && touch && started && this.wasStarted === false) this.since = nowMs;
    this.wasStarted = started;
    return this.since !== null && touch && !used && nowMs - this.since < HAND_MS;
  }
}

/** Le cran dont le centre (`y`, en px de l'écran) est le plus proche du doigt. */
export function nearestNotch(y: number, centers: readonly { notch: Notch; y: number }[]): Notch {
  let best = centers[0]!;
  for (const c of centers) if (Math.abs(c.y - y) < Math.abs(best.y - y)) best = c;
  return best.notch;
}
