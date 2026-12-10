/**
 * Catalogue des pièces de voie, comme un vrai circuit en bois (GDD §5.2).
 * M1 : droites et courbes seulement ; pente, pont, tunnel, passage à niveau, gare et
 * aiguillage arrivent aux jalons suivants.
 */
import type { FeatureKind } from '../world/biomes';

const deg = (d: number): number => (d * Math.PI) / 180;

export const STRAIGHT_LENGTHS: readonly number[] = [8, 16];
export const CURVE_ANGLES: readonly number[] = [deg(22.5), deg(45)];
export const CURVE_RADII: readonly number[] = [30, 40];
export const MIN_RADIUS = 25;

export type PieceSpec =
  | { readonly id: string; readonly kind: 'line'; readonly length: number; readonly weight: number }
  | { readonly id: string; readonly kind: 'arc'; readonly angle: number; readonly weight: number };

/** Poids de tirage : beaucoup de droites, des courbes douces, quelques courbes franches. */
export const PIECES: readonly PieceSpec[] = [
  { id: 'STRAIGHT_8', kind: 'line', length: 8, weight: 3 },
  { id: 'STRAIGHT_16', kind: 'line', length: 16, weight: 3 },
  { id: 'CURVE_22', kind: 'arc', angle: deg(22.5), weight: 2 },
  { id: 'CURVE_45', kind: 'arc', angle: deg(45), weight: 1 },
];

/**
 * Pièces spéciales (M2) : une droite à plat, de longueur propre à chaque type. Le petit pont
 * enjambe un ruisseau, le viaduc une vallée, le tunnel traverse une butte, le passage à niveau
 * croise une route.
 */
export const FEATURE_LENGTH: Readonly<Record<FeatureKind, number>> = {
  bridge: 16,
  viaduct: 48,
  tunnel: 32,
  crossing: 8,
  // 48 m au plus : une pièce plus longue changerait toutes les graines (`FEATURE_FREE_METERS`).
  seaBridge: 48,
  // Le port (jalon D) : un quai le long de la voie, une jetée et son phare.
  harbour: 48,
};

/**
 * Pièces raboutables (addendum 0.4, jalon C) : le pont de mer se pose par 1 à 3, donc des ponts
 * de 48, 96 ou 144 m.
 */
export const FEATURE_CHAIN: Readonly<Partial<Record<FeatureKind, readonly [number, number]>>> = {
  seaBridge: [1, 3],
};

/**
 * Gare (GDD §5.8, M5) : une droite à plat, le long d'un quai. Placée par le `TrackStreamer`
 * (toutes les 2 à 3 min), pas par le biome.
 */
export const STATION_LENGTH = 40;

/** Voie ordinaire entre deux pièces spéciales (m) : une toutes les 20 à 35 s à 8 m/s. */
export const FEATURE_SPACING: readonly [number, number] = [160, 280];
