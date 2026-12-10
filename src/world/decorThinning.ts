import type { DecorKind } from '../models/decor';

/**
 * Décor de remplissage, que la qualité adaptative peut éclaircir (plan M4.6). Les repères
 * (maisons, moulins, lampadaires, clôtures, immeubles) restent toujours.
 */
export const FILLER_DECOR: ReadonlySet<DecorKind> = new Set<DecorKind>([
  'roundTree',
  'pineTree',
  'snowPine',
  'bush',
  'flowers',
  'mushroom',
  'mossRock',
  'rock',
  'haystack',
]);

/** Densité la plus basse que la qualité adaptative impose au décor de remplissage. */
export const MIN_DECOR_DENSITY = 0.4;

/**
 * L'objet posé en (x, z) reste-t-il à cette densité (0 à 1) ? Tirage fixe par position :
 * les mêmes objets disparaissent toujours, et ceux gardés à 0,4 le sont aussi à 0,6.
 */
export function decorKept(x: number, z: number, density: number): boolean {
  if (density >= 1) return true;
  let h =
    Math.imul(Math.round(x * 16) | 0, 0x27d4eb2d) ^ Math.imul(Math.round(z * 16) | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 0x100000000 < density;
}
