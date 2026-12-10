/**
 * Accumulateur de pas fixe : la logique avance par pas de `step` secondes,
 * le rendu interpole avec `alpha` (fraction du pas suivant déjà écoulée).
 * Au-delà de `maxSteps` pas par frame, le retard est jeté (pas de spirale de la mort).
 */
export class FixedStepClock {
  private accumulator = 0;
  private stepsDone = 0;

  constructor(
    readonly step: number,
    public maxSteps: number,
  ) {}

  /** Ajoute la durée de la frame et renvoie le nombre de pas logiques à exécuter. */
  advance(frameSeconds: number): number {
    if (!(frameSeconds > 0)) return 0;
    this.accumulator += frameSeconds;
    let steps = Math.floor(this.accumulator / this.step);
    if (steps > this.maxSteps) {
      steps = this.maxSteps;
      this.accumulator = this.accumulator % this.step;
    } else {
      this.accumulator -= steps * this.step;
    }
    this.stepsDone += steps;
    return steps;
  }

  get alpha(): number {
    return this.accumulator / this.step;
  }

  get simulatedSeconds(): number {
    return this.stepsDone * this.step;
  }
}
