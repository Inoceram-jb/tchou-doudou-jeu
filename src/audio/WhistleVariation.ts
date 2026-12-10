/** Décalages de hauteur successifs quand l'enfant siffle en rafale : une petite mélodie. */
const OFFSETS = [0, 0.06, -0.05, 0.1, -0.08, 0.04, 0.13, -0.03];
const RESET_AFTER_MS = 3000;

/** GDD §6.2 : spammer le sifflet fait varier légèrement la hauteur, jamais le volume. */
export class WhistleVariation {
  private index = 0;
  private lastMs = Number.NEGATIVE_INFINITY;

  /** Multiplicateur de hauteur pour le sifflet joué à `nowMs`. */
  next(nowMs: number): number {
    if (nowMs - this.lastMs > RESET_AFTER_MS) this.index = 0;
    this.lastMs = nowMs;
    const offset = OFFSETS[this.index % OFFSETS.length] as number;
    this.index++;
    return 1 + offset;
  }
}
