import type { Notch } from '../train/SpeedController';

/**
 * L'autodrive coupe ce temps après le début du quai (m) : à 13 m/s, l'inertie (≈ 4 m) l'arrête
 * bien dans la zone d'arrêt, et le train se range seul le long des passagers.
 */
const BRAKE_AFTER = 2;

/**
 * `?autodrive=station` (e2e, captures de l'arrêt en gare) : l'autodrive roule au cran 3,
 * s'arrête au quai de chaque gare, puis repart quand la visite est comptée.
 */
export class StationAutodrive {
  /** Début du quai de la gare où l'on s'arrête (−1 : on roule). */
  private stopping = -1;
  /** Début du quai de la dernière gare visitée : on n'y revient pas. */
  private visited = -1;
  private visitsBefore = 0;

  /**
   * `front` : avant du train ; `aheadS` : début du quai de la prochaine gare (−1 : aucune) ;
   * `visits` : gares visitées depuis toujours.
   */
  notch(front: number, aheadS: number, visits: number): Notch {
    if (this.stopping >= 0) {
      if (visits <= this.visitsBefore) return 0;
      this.visited = this.stopping;
      this.stopping = -1;
    }
    if (aheadS >= 0 && aheadS !== this.visited && front >= aheadS + BRAKE_AFTER) {
      this.stopping = aheadS;
      this.visitsBefore = visits;
      return 0;
    }
    return 3;
  }
}
