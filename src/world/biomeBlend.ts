import type { Segment } from '../track/segments';
import { BIOMES, type BiomeId } from './biomeIds';

/** Poids de chaque biome en un point (somme = 1). */
export type BiomeWeights = Record<BiomeId, number>;

/** Le mélange commence 30 m après la pointe et dure 80 m (GDD §5.6 : 60 à 100 m). */
export const BLEND_DELAY = 30;
export const BLEND_LENGTH = 80;

export const newBiomeWeights = (): BiomeWeights => ({
  countryside: 0,
  forest: 0,
  mountain: 0,
  city: 0,
  desert: 0,
  sea: 0,
  candy: 0,
});

export function clearWeights(w: BiomeWeights): BiomeWeights {
  for (const id of BIOMES) w[id] = 0;
  return w;
}

/** Poids des biomes à l'abscisse locale `u` d'un segment. */
export function biomeWeightsAt(seg: Segment, u: number, out: BiomeWeights): BiomeWeights {
  clearWeights(out);
  const tr = seg.transition;
  if (!tr) {
    out[seg.biome] = 1;
    return out;
  }
  const raw = (seg.startS + u - tr.atS - BLEND_DELAY) / BLEND_LENGTH;
  const x = raw < 0 ? 0 : raw > 1 ? 1 : raw;
  const t = x * x * (3 - 2 * x);
  out[tr.from] += 1 - t;
  out[seg.biome] += t;
  return out;
}

/**
 * Valeur d'un biome pondérée par le mélange, sommée dans l'ordre de `BIOMES` : les sommes
 * flottantes ne bougent pas quand on ajoute un biome de poids nul. `value` : une fonction de
 * module (pas de fermeture recréée à chaque image).
 */
export function blendOf(w: BiomeWeights, value: (id: BiomeId) => number): number {
  let sum = 0;
  for (const id of BIOMES) sum += w[id] * value(id);
  return sum;
}

/** Biome dominant. */
export function dominantBiome(w: BiomeWeights): BiomeId {
  let best: BiomeId = 'countryside';
  for (const id of BIOMES) if (w[id] > w[best]) best = id;
  return best;
}
