import type { BiomeId } from '../world/biomeIds';
import { BASE_BIOMES } from '../world/biomes';

/**
 * Surprises (GDD §12) : tout le contenu de base est là dès le départ ; les surprises
 * s'ajoutent, débloquées par la progression cumulée entre les sessions (§14).
 */
export const SURPRISES = [
  'starLoco',
  'rainbowWagon',
  'cityFireworks',
  'duckWhistle',
  'hats',
  'rainbowTrack',
  // Le pays des Bonbons (addendum 0.4, jalon E) : ouvre le biome `candy` aux aiguillages.
  'candyLand',
] as const;
export type SurpriseId = (typeof SURPRISES)[number];

export const isSurpriseId = (v: unknown): v is SurpriseId => SURPRISES.includes(v as SurpriseId);

/** Ce que les règles regardent dans la progression sauvegardée. */
export interface ProgressSnapshot {
  /** Album 1 : toutes les lettres du prénom ; sans prénom, 6 lettres (`LetterAlbum.firstGoal`). */
  readonly firstGoal: boolean;
  /** Album 2 : le reste de l'alphabet. */
  readonly alphabetComplete: boolean;
  readonly stations: number;
  readonly nights: number;
  readonly whistles: number;
  /** Biomes déjà vus (une fois chacun). */
  readonly biomesSeen: readonly BiomeId[];
}

export const STATIONS_FOR_RAINBOW_WAGON = 10;
export const WHISTLES_FOR_DUCK = 50;

/** Biomes que Bonbons attend (addendum 0.4, BI3). */
const CANDY_LAND_NEEDS = ['desert', 'sea'] as const;

/** Surprise `candyLand` (addendum 0.4 §1) : le train a vu la mer et le désert. */
export const candyLandEarned = (seen: readonly string[]): boolean =>
  CANDY_LAND_NEEDS.every((id) => seen.includes(id));

/** Conditions du GDD §12, dans l'ordre du tableau. */
const RULES: Readonly<Record<SurpriseId, (p: ProgressSnapshot) => boolean>> = {
  starLoco: (p) => p.firstGoal,
  rainbowWagon: (p) => p.stations >= STATIONS_FOR_RAINBOW_WAGON,
  cityFireworks: (p) => p.nights >= 1,
  duckWhistle: (p) => p.whistles >= WHISTLES_FOR_DUCK,
  // Les 4 biomes de base (GDD §12) : les biomes rares n'y comptent pas (20 novembre 2026).
  hats: (p) => BASE_BIOMES.every((id) => p.biomesSeen.includes(id)),
  rainbowTrack: (p) => p.alphabetComplete,
  candyLand: (p) => candyLandEarned(p.biomesSeen),
};

/** Surprises méritées et pas encore débloquées, dans l'ordre du GDD. */
export function newlyEarned(p: ProgressSnapshot, unlocked: ReadonlySet<string>): SurpriseId[] {
  return SURPRISES.filter((id) => !unlocked.has(id) && RULES[id](p));
}

/** `?unlock=all` ou `?unlock=hats,duckWhistle` (raccourci debug, GDD §13 M7). */
export function parseSurprises(raw: string): SurpriseId[] {
  if (raw.trim() === 'all') return [...SURPRISES];
  const asked = new Set(raw.split(',').map((s) => s.trim()));
  return SURPRISES.filter((id) => asked.has(id));
}
