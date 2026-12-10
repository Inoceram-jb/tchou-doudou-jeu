import type { Rng } from '../core/Rng';
import type { Precipitation } from './weather';

/** Gouttes ou flocons au plus (qualité la plus haute). */
export const PRECIP_COUNT = 1400;
/**
 * Boîte de pluie centrée sur la caméra (m) : demi-côté, hauteur au-dessus et en dessous d'elle
 * (la caméra de poursuite regarde vers le bas : il faut des gouttes jusqu'au sol).
 */
export const PRECIP_BOX = { half: 20, above: 7, below: 13 } as const;

export interface FallStyle {
  /** Vitesse de chute (m/s). */
  readonly speed: number;
  /** Balancement de côté (m) : les flocons seulement. */
  readonly sway: number;
}

/**
 * La pluie tombe droit et vite ; la neige lentement, en se balançant ; les vermicelles entre
 * les deux, en virevoltant un peu.
 */
export const FALL_STYLES = {
  rain: { speed: 13, sway: 0 },
  snow: { speed: 1.7, sway: 0.45 },
  sprinkles: { speed: 4.5, sway: 0.2 },
} as const satisfies Record<Precipitation, FallStyle>;

export interface Drop {
  x: number;
  y: number;
  z: number;
}

/** Nombre de particules pour cette densité de décor (qualité adaptative : 1 = la plus belle). */
export function precipitationCount(density: number): number {
  const d = Math.min(1, Math.max(0, density));
  return Math.round(PRECIP_COUNT * (0.3 + 0.7 * d));
}

const wrap = (v: number, size: number): number => v - Math.floor(v / size) * size;

/**
 * Pluie et neige (addendum 0.3 §4), logique pure : chaque particule a sa place dans le monde
 * (pavage périodique de la boîte), elle tombe et reparaît en haut. La boîte suit la caméra : on
 * avance au milieu des gouttes, celles qu'on laisse derrière reparaissent devant.
 */
export class PrecipitationField {
  private readonly bx = new Float32Array(PRECIP_COUNT);
  private readonly by = new Float32Array(PRECIP_COUNT);
  private readonly bz = new Float32Array(PRECIP_COUNT);
  private readonly phase = new Float32Array(PRECIP_COUNT);
  /** Chaque particule tombe un peu plus ou un peu moins vite que les autres. */
  private readonly pace = new Float32Array(PRECIP_COUNT);

  constructor(rng: Rng) {
    const side = PRECIP_BOX.half * 2;
    const height = PRECIP_BOX.above + PRECIP_BOX.below;
    for (let i = 0; i < PRECIP_COUNT; i++) {
      this.bx[i] = rng.range(0, side);
      this.by[i] = rng.range(0, height);
      this.bz[i] = rng.range(0, side);
      this.phase[i] = rng.range(0, Math.PI * 2);
      this.pace[i] = rng.range(0.8, 1.2);
    }
  }

  /**
   * Position de la particule `i` autour du centre (cx, cy, cz), dans le même repère que lui.
   * `fallen` : mètres de chute cumulés (vitesse × temps, sans à-coup quand la vitesse change) ;
   * `t` : temps (s), pour le balancement.
   */
  position(
    i: number,
    fallen: number,
    t: number,
    style: FallStyle,
    cx: number,
    cy: number,
    cz: number,
    out: Drop,
  ): Drop {
    const side = PRECIP_BOX.half * 2;
    const height = PRECIP_BOX.above + PRECIP_BOX.below;
    const ph = this.phase[i] as number;
    const x0 = cx - PRECIP_BOX.half;
    const y0 = cy - PRECIP_BOX.below;
    const z0 = cz - PRECIP_BOX.half;
    out.x = x0 + wrap((this.bx[i] as number) - x0, side);
    out.y = y0 + wrap((this.by[i] as number) - fallen * (this.pace[i] as number) - y0, height);
    out.z = z0 + wrap((this.bz[i] as number) - z0, side);
    if (style.sway > 0) {
      out.x += style.sway * Math.sin(t * 0.9 + ph);
      out.z += style.sway * Math.sin(t * 0.7 + ph * 1.7);
    }
    return out;
  }
}
