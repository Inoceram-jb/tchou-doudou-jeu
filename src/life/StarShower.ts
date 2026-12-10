import type { Rng } from '../core/Rng';

/** Une pluie : 3 à 5 étoiles ; `gap` : délai (s) entre deux départs (une étoile file 1,3 s). */
export const STAR_SHOWER = { count: [3, 5], gap: 1.6 } as const;

/**
 * Pluie d'étoiles filantes de la Lune qui dit bonne nuit (addendum 0.2, V5b) : elles partent
 * l'une après l'autre, de chaque côté à tour de rôle. Le ciel n'en montre qu'une à la fois
 * (`EventStage`) : `launch` refuse tant que la précédente file, on réessaie au pas suivant.
 */
export class StarShower {
  /** Étoiles lancées depuis le début (debug, e2e). */
  launched = 0;
  private left = 0;
  private wait = 0;

  constructor(private readonly rng: Rng) {}

  start(): void {
    this.left = this.rng.int(STAR_SHOWER.count[0], STAR_SHOWER.count[1]);
    this.wait = 0;
  }

  update(dt: number, launch: (side: 1 | -1) => boolean): void {
    if (this.left === 0) return;
    this.wait -= dt;
    if (this.wait > 0 || !launch(this.left % 2 === 0 ? 1 : -1)) return;
    this.left--;
    this.launched++;
    this.wait = STAR_SHOWER.gap;
  }
}
