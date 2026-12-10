import type { Rng } from '../core/Rng';

/** Un bouquet : devant le train (m), sur le côté (m), en hauteur (m). */
export interface FireworkSpot {
  ahead: number;
  side: number;
  height: number;
}

/**
 * Spectacle de la ville la nuit (surprise « première nuit », GDD §12) : un premier bouquet
 * peu après l'arrivée en ville la nuit, puis toutes les 14 à 30 s ; 2 à 4 bouquets loin
 * devant, assez bas pour la caméra de poursuite (qui voit peu de ciel).
 */
export const CITY_SHOW = {
  firstDelay: [4, 9],
  interval: [14, 30],
  count: [2, 4],
  ahead: [35, 65],
  side: 22,
  height: [11, 17],
} as const;

/** Quand lancer un spectacle et où (pur, seedé). */
export class CityFireworks {
  private wait: number | null = null;

  constructor(private readonly rng: Rng) {}

  /** Vrai quand un spectacle commence ; `out` reçoit alors ses bouquets. */
  update(dt: number, active: boolean, out: FireworkSpot[]): boolean {
    if (!active) {
      this.wait = null;
      return false;
    }
    const r = this.rng;
    this.wait ??= r.range(CITY_SHOW.firstDelay[0], CITY_SHOW.firstDelay[1]);
    this.wait -= dt;
    if (this.wait > 0) return false;
    this.wait = r.range(CITY_SHOW.interval[0], CITY_SHOW.interval[1]);
    out.length = 0;
    const n = r.int(CITY_SHOW.count[0], CITY_SHOW.count[1]);
    for (let k = 0; k < n; k++) {
      out.push({
        ahead: r.range(CITY_SHOW.ahead[0], CITY_SHOW.ahead[1]),
        side: r.range(-CITY_SHOW.side, CITY_SHOW.side),
        height: r.range(CITY_SHOW.height[0], CITY_SHOW.height[1]),
      });
    }
    return true;
  }
}
