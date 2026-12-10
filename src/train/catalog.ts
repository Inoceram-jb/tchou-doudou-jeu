import { BASE_COLORS, type BaseColor } from '../models/palette';
import type { SurpriseId } from '../unlocks/UnlockRules';

/**
 * Catalogue des locomotives et des wagons (GDD §8). Données pures : les modèles 3D, les
 * sifflets et le dépôt s'appuient dessus. Les surprises (loco Étoile, wagon arc-en-ciel,
 * GDD §12) sont au bout des listes et n'apparaissent au dépôt qu'une fois débloquées.
 */
export const LOCO_IDS = ['steam', 'diesel', 'express', 'tram', 'mountain', 'star'] as const;
export type LocoId = (typeof LOCO_IDS)[number];

export const WAGON_KINDS = [
  'passenger',
  'cattle',
  'logs',
  'tank',
  'cars',
  'toys',
  'letters',
  'caboose',
  'rainbow',
] as const;
export type WagonKind = (typeof WAGON_KINDS)[number];

/** Locos et wagons qui sont des surprises : la surprise qui les débloque. */
export const LOCKED_BY: Readonly<Partial<Record<LocoId | WagonKind, SurpriseId>>> = {
  star: 'starLoco',
  rainbow: 'rainbowWagon',
};

/** GDD §8.2 : jusqu'à 8 wagons. */
export const MAX_WAGONS = 8;

export interface WagonConfig {
  readonly kind: WagonKind;
  readonly color: BaseColor;
  /** Wagon-lettres : lettre affichée (parmi celles collectées), sinon absente. */
  readonly letter?: string;
}

export interface TrainConfig {
  readonly loco: LocoId;
  readonly wagons: readonly WagonConfig[];
}

/** Couleur d'un wagon dont la couleur sauvegardée est illisible. */
export const DEFAULT_WAGON_COLOR: BaseColor = 'sky';

/** Le train de la toute première partie (celui de M1). */
export const DEFAULT_TRAIN: TrainConfig = {
  loco: 'steam',
  wagons: [
    { kind: 'passenger', color: 'sky' },
    { kind: 'logs', color: 'apple' },
    { kind: 'tank', color: 'sun' },
  ],
};

export const isLocoId = (v: unknown): v is LocoId => LOCO_IDS.includes(v as LocoId);
export const isWagonKind = (v: unknown): v is WagonKind => WAGON_KINDS.includes(v as WagonKind);
export const isBaseColor = (v: unknown): v is BaseColor => BASE_COLORS.includes(v as BaseColor);

/**
 * `?wagons=cattle,cars` (tests et captures, addendum 0.3 §8) : les wagons dans l'ordre, doublons
 * compris, `MAX_WAGONS` au plus, couleurs à tour de rôle ; `null` si aucun type n'est connu.
 */
export function parseWagons(raw: string): WagonConfig[] | null {
  const kinds = raw.split(',').filter(isWagonKind).slice(0, MAX_WAGONS);
  if (kinds.length === 0) return null;
  return kinds.map((kind, i) => ({ kind, color: BASE_COLORS[i % BASE_COLORS.length] as BaseColor }));
}
