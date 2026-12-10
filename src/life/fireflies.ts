import type { Rng } from '../core/Rng';
import { blendOf, type BiomeWeights } from '../world/biomeBlend';
import type { BiomeId } from '../world/biomeIds';
import { BIOME_DEFS } from '../world/biomes';

export const FIREFLY_COUNT = 80;
/** Demi-côté du carré de lucioles centré sur le train (m). */
export const FIREFLY_RADIUS = 36;
/** Amplitude de leur vol (m). */
const DRIFT = 1.6;

export interface FireflyPoint {
  x: number;
  z: number;
  /** Éclat de 0 à 1 (clignotement doux). */
  glow: number;
  /** Case du pavage : change quand la luciole « réapparaît » de l'autre côté. */
  cell: number;
}

const FIREFLIES = (id: BiomeId): number => BIOME_DEFS[id].fireflies;

/** Part du mélange de biomes qui a des lucioles (`BiomeDefinition.fireflies`). */
export const fireflyWeight = (w: BiomeWeights): number => blendOf(w, FIREFLIES);

/** 0 sans lucioles ou le jour ; monte au crépuscule (nuit > 0,4), 1 en pleine nuit. */
export function fireflyStrength(forest: number, nightness: number): number {
  const n = Math.min(1, Math.max(0, (nightness - 0.4) / 0.5));
  return Math.max(0, Math.min(1, forest)) * n * n * (3 - 2 * n);
}

const wrap = (v: number, size: number): number => v - Math.floor(v / size) * size;

/**
 * Lucioles de la forêt la nuit (GDD §6.3, §6.4), logique pure : chaque luciole a sa place
 * dans le monde (pavage périodique de côté 2 R), elle vole en petites boucles et clignote.
 * Le carré suit le train : il passe au milieu d'elles, celles qu'il laisse derrière
 * réapparaissent devant.
 */
export class FireflyField {
  private readonly bx = new Float32Array(FIREFLY_COUNT);
  private readonly bz = new Float32Array(FIREFLY_COUNT);
  private readonly phase = new Float32Array(FIREFLY_COUNT);
  private readonly speed = new Float32Array(FIREFLY_COUNT);

  constructor(rng: Rng) {
    const size = FIREFLY_RADIUS * 2;
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      this.bx[i] = rng.range(0, size);
      this.bz[i] = rng.range(0, size);
      this.phase[i] = rng.range(0, Math.PI * 2);
      this.speed[i] = rng.range(0.6, 1.4);
    }
  }

  /** Position (absolue) de la luciole `i` au temps `t` autour de (cx, cz). */
  position(i: number, t: number, cx: number, cz: number, out: FireflyPoint): FireflyPoint {
    const size = FIREFLY_RADIUS * 2;
    const ph = this.phase[i] as number;
    const sp = this.speed[i] as number;
    const ox = wrap((this.bx[i] as number) - (cx - FIREFLY_RADIUS), size);
    const oz = wrap((this.bz[i] as number) - (cz - FIREFLY_RADIUS), size);
    const gx = cx - FIREFLY_RADIUS + ox;
    const gz = cz - FIREFLY_RADIUS + oz;
    out.x = gx + DRIFT * Math.sin(t * 0.37 * sp + ph);
    out.z = gz + DRIFT * Math.sin(t * 0.29 * sp + ph * 1.7);
    out.cell =
      Math.round((gx - (this.bx[i] as number)) / size) * 7919 +
      Math.round((gz - (this.bz[i] as number)) / size);
    const s = Math.max(0, Math.sin(t * 1.1 * sp + ph * 2.3));
    out.glow = s * s * s;
    return out;
  }

  /** Hauteur de vol au-dessus du sol (m), variable d'une luciole à l'autre. */
  height(i: number, t: number): number {
    const ph = this.phase[i] as number;
    return 1.2 + 0.9 * (1 + Math.sin(ph * 3.1)) + 0.4 * Math.sin(t * 0.5 + ph);
  }
}
