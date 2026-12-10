/**
 * Couches d'ambiance qui vont et viennent (logique pure, `AmbiencePlayer`) : le volume monte,
 * tient, retombe vers `floor`, puis reste là le temps d'une pause. Un son continu fatigue à la
 * longue (retour de recette M4 sur le feuillage ; 0.6 D, sur les cloches d'alpage).
 */
type Range = readonly [number, number];

export interface SwellShape {
  /** Entre deux montées, il reste ce filet (part du sommet). */
  readonly floor: number;
  readonly rise: Range;
  readonly hold: Range;
  readonly fall: Range;
  readonly peak: Range;
  /** Silence relatif après la retombée (s). */
  readonly pause: Range;
}

/** Bouffées du feuillage synthétisé. */
export const GUST: SwellShape = {
  floor: 0.12,
  rise: [1.4, 2.4],
  hold: [0.4, 1.4],
  fall: [2, 3.4],
  peak: [0.6, 1],
  pause: [4, 10],
};

/** Cloches d'alpage en fichier : une dizaine de secondes, puis 15 à 40 s de silence. */
export const INTERMITTENT: SwellShape = {
  floor: 0,
  rise: [2, 4],
  hold: [6, 14],
  fall: [3, 5],
  peak: [0.7, 1],
  pause: [15, 40],
};

export interface Swell {
  readonly rise: number;
  readonly hold: number;
  readonly fall: number;
  readonly peak: number;
  /** Délai jusqu'à la montée suivante (s). */
  readonly wait: number;
}

/** Prochaine montée ; `rand` (0 à 1) est tiré dans l'ordre montée, palier, retombée, sommet, pause. */
export function nextSwell(shape: SwellShape, rand: () => number): Swell {
  const pick = ([a, b]: Range) => a + (b - a) * rand();
  const rise = pick(shape.rise);
  const hold = pick(shape.hold);
  const fall = pick(shape.fall);
  const peak = pick(shape.peak);
  return { rise, hold, fall, peak, wait: rise + hold + fall + pick(shape.pause) };
}
