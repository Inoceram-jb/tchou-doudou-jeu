import type { AmbienceDefinition } from '../audio/ambience';
import type { BiomeMusic } from '../audio/music';
import type { AgentKind } from '../life/agentKinds';
import type { EventType } from '../life/SpontaneousEvents';
import type { DecorKind } from '../models/decor';
import type { BiomePrecipitation } from '../sky/weather';
import type { StickerId } from '../stickers/catalog';
import type { RareBand } from '../track/junctionDraw';
import type { SurpriseId } from '../unlocks/UnlockRules';
import type { CountAnimal } from '../voice/voiceLines';
import { BIOME_DEFS } from './biomeDefs';
import { BIOMES, type BiomeId } from './biomeIds';

export { BIOME_DEFS };

/**
 * Motif du sol : damier de champs, sous-bois, alpages, pavés et parcs, sable ridé, îles, damier
 * pastel des Bonbons.
 */
export type GroundPattern = 'fields' | 'forest' | 'mountain' | 'city' | 'dunes' | 'sea' | 'candy';

/** Pièces de voie spéciales (jalon M2) ; le pont de mer et le port (addendum 0.4) en fin de liste. */
export const FEATURES = ['bridge', 'viaduct', 'tunnel', 'crossing', 'seaBridge', 'harbour'] as const;
export type FeatureKind = (typeof FEATURES)[number];

/**
 * Pièces spéciales hors du réglage commun (la mer, addendum 0.4 jalon C : des ponts fréquents,
 * jusque dans la branche prévisualisée, et seulement au-dessus de l'eau).
 */
export interface FeatureRules {
  /** Voie ordinaire entre deux pièces (m), au lieu de `FEATURE_SPACING`. */
  readonly spacing: readonly [number, number];
  /** Dans une branche prévisualisée, des pièces à partir de cette distance de la pointe (m). */
  readonly inBranchFrom?: number;
  /** Aucune pièce tant que la voie est plus basse (m). */
  readonly minTrackY?: number;
  /** Première pièce spéciale de chaque visite du biome (le port de la mer, jalon D). */
  readonly opening?: FeatureKind;
}

export type TunnelMound = 'grass' | 'redButte' | 'cake';

export interface WeightedKind<K> {
  readonly kind: K;
  readonly weight: number;
}

/**
 * Définition déclarative d'un biome (GDD §5.6), un fichier par biome dans `biomeDefs/`.
 * Couleurs en sRGB hexadécimal.
 */
export interface BiomeDefinition {
  readonly id: BiomeId;
  readonly sky: string;
  readonly fog: string;
  readonly ground: { readonly low: string; readonly high: string; readonly pattern: GroundPattern };
  readonly terrain: {
    /** Amplitude du relief (m) loin de la voie. */
    readonly amplitude: number;
    /** Taille caractéristique des collines (m). */
    readonly scale: number;
    /** Altitude de la neige (montagne). */
    readonly snowLine?: number;
    /** Décalage du relief (m) : la mer est un fond d'où émergent des îlots. */
    readonly base?: number;
  };
  readonly decor: readonly WeightedKind<DecorKind>[];
  /** Objets de décor pour 1000 m² hors couloir de la voie. */
  readonly density: number;
  /** Clôtures le long des lignes droites (probabilité par droite). */
  readonly fences: number;
  /** Amplitude des pentes douces de la voie (m). */
  readonly trackElevation: number;
  readonly features: readonly WeightedKind<FeatureKind>[];
  /** Réglage propre des pièces spéciales (absent : celui de la V0.1). */
  readonly featureRules?: FeatureRules;
  /**
   * Proposé à un aiguillage seulement si la voie y passe au moins à cette hauteur (m) : la mer,
   * pour que la voie n'y entre pas sous l'eau (absent : partout).
   */
  readonly entryMinY?: number;
  /** L'eau des rivières sous les ponts (absent : bleue) : le chocolat des Bonbons. */
  readonly waterColor?: string;
  /** Ce que traverse le tunnel : la butte d'herbe, la butte rouge du désert, le gâteau. */
  readonly tunnelMound: TunnelMound;
  /** Silhouette de collines lointaines. */
  readonly hills: { readonly height: number; readonly color: string; readonly peaks: boolean };
  /** Ambiance sonore (GDD §17.2) : niveaux des couches le jour et la nuit. */
  readonly ambience: AmbienceDefinition;
  /** Pistes de musique (GDD §17.1), et celles qu'il emprunte tant que les siennes manquent. */
  readonly music: BiomeMusic;
  /** Icône de destination (GDD §5.4) : panneaux de branche et bulle du HUD. */
  readonly icon: string;
  /** Autocollant gagné quand le train y entre (addendum 0.3 §6). */
  readonly sticker: StickerId;
  /** Habitants : poids d'apparition par espèce (absent = jamais). */
  readonly agents: Readonly<Partial<Record<AgentKind, number>>>;
  /** Événements spontanés (GDD §6.3) : poids par type (absent = jamais). */
  readonly events: Readonly<Partial<Record<EventType, number>>>;
  /** Espèce du troupeau qui traverse (événement `herd`). */
  readonly herdKind: AgentKind;
  /** Animaux du défi « Combien ? » (GDD §10.2) ; vide : pas de défi ici. */
  readonly countAnimals: readonly CountAnimal[];
  /** Lucioles la nuit (GDD §6.3), de 0 à 1. */
  readonly fireflies: number;
  /** La citerne y arrose (addendum 0.3 §9). */
  readonly canWater: boolean;
  /** Ce que la citerne y fait pousser : des petites sucettes (Bonbons) ; absent : des fleurs. */
  readonly sprouts?: 'lollipops';
  /** Feux d'artifice la nuit, une fois la surprise `cityFireworks` débloquée (GDD §12). */
  readonly fireworks: boolean;
  /** Éclat du Soleil, de 0 à 1 : au désert, halo et longs rayons (addendum 0.4, jalon B). */
  readonly sunGlow: number;
  /** Le Soleil porte des lunettes de soleil (la mer, addendum 0.4 jalon D) : 1 ; absent : 0. */
  readonly sunShades?: number;
  /** Ce qui tombe pendant une averse ; `none` : jamais d'averse (addendum 0.4, le désert). */
  readonly precipitation: BiomePrecipitation;
  /**
   * Biome rare (addendum 0.4 §4) : probabilité d'être proposé à un aiguillage, largeur de sa
   * bande. 0 : biome de base, tiré comme en 0.3.
   */
  readonly rarity: number;
  /** Biome rare proposé seulement une fois cette surprise débloquée (Bonbons, jalon E). */
  readonly lockedBy?: SurpriseId;
}

/**
 * Biomes de base, dans l'ordre de `BIOMES` : la liste du tirage habituel d'un aiguillage. Figée
 * (empreintes `tests/unit/world/fixtures`) : un biome rare n'y entre jamais.
 */
export const BASE_BIOMES: readonly BiomeId[] = BIOMES.filter((id) => BIOME_DEFS[id].rarity === 0);

/** Bandes des biomes rares, dans l'ordre de `BIOMES`. */
export const RARE_BANDS: readonly RareBand<BiomeId>[] = BIOMES.filter(
  (id) => BIOME_DEFS[id].rarity > 0,
).map((id) => ({ biome: id, rarity: BIOME_DEFS[id].rarity }));

/** Biomes rares, verrouillés ou non. */
export const RARE_BIOMES: readonly BiomeId[] = RARE_BANDS.map((b) => b.biome);

/**
 * Biomes rares proposables aux aiguillages : ceux sans verrou, et ceux dont la surprise est
 * débloquée (`unlocked`).
 */
export function openRareBiomes(unlocked: (id: SurpriseId) => boolean): BiomeId[] {
  return RARE_BIOMES.filter((id) => {
    const lock = BIOME_DEFS[id].lockedBy;
    return lock === undefined || unlocked(lock);
  });
}
