import type { AgentKind } from '../life/agentKinds';
import type { EventType } from '../life/SpontaneousEvents';
import type { Landmark } from '../models/decor';
import type { BiomeId } from '../world/biomeIds';
import { BIOME_DEFS, type FeatureKind } from '../world/biomes';
import type { Encounter } from '../world/encounters';
import { STICKERS, type StickerId } from './catalog';

/** Animaux et amis : gagnés quand ils répondent au sifflet. */
const AGENT_STICKER: Readonly<Record<AgentKind, StickerId>> = {
  cow: 'cow',
  sheep: 'sheep',
  chicken: 'chicken',
  bird: 'bird',
  pedestrian: 'pedestrian',
  child: 'child',
  dog: 'dog',
  deer: 'deer',
  rabbit: 'rabbit',
  marmot: 'marmot',
  goat: 'goat',
  farmer: 'farmer',
  owl: 'owl',
  camel: 'camel',
  fennec: 'fennec',
  boat: 'boat',
  gull: 'gull',
  gummyBear: 'gummyBear',
};

const FEATURE_STICKER: Readonly<Record<FeatureKind, StickerId>> = {
  bridge: 'bridge',
  viaduct: 'viaduct',
  tunnel: 'tunnel',
  crossing: 'crossing',
  seaBridge: 'seaBridge',
  harbour: 'harbour',
};

/** Événements spontanés (ceux du copilote comptent aussi). */
const EVENT_STICKER: Readonly<Record<EventType, StickerId>> = {
  cowOnTrack: 'cowOnTrack',
  balloon: 'balloon',
  plane: 'plane',
  herd: 'herd',
  convoy: 'convoy',
  shootingStar: 'shootingStar',
  dolphins: 'dolphin',
};

/** Lieux remarquables du décor, vus du train (addendum 0.4). */
const LANDMARK_STICKER: Readonly<Record<Landmark, StickerId>> = {
  oasis: 'oasis',
  caramelPond: 'caramelPond',
};

export const stickerForAgent = (kind: AgentKind): StickerId => AGENT_STICKER[kind];

/** Ce que le train rencontre : la pièce de voie, l'événement, la nuit, l'averse, l'arche. */
export function stickerForEncounter(e: Encounter): StickerId {
  switch (e.kind) {
    case 'feature':
      return FEATURE_STICKER[e.feature];
    case 'event':
      return EVENT_STICKER[e.event];
    case 'night':
      return 'night';
    case 'weather':
      return e.weather;
    case 'rainbow':
      return 'rainbow';
    case 'landmark':
      return LANDMARK_STICKER[e.landmark];
  }
}

/** Ce que la progression sauvegardée dit des rencontres passées. */
export interface StickerProgress {
  readonly biomesSeen: readonly BiomeId[];
  /** Gares visitées (arrêt complet, puis départ). */
  readonly stations: number;
  /** Nuits vécues en entier. */
  readonly nights: number;
}

/**
 * Autocollants mérités d'après la progression : chaque biome vu, la gare dès la première gare
 * visitée, la nuit dès la première nuit vécue (migration v4, et chaque seconde en jeu). Dans
 * l'ordre du catalogue.
 */
export function stickersFromProgress(p: StickerProgress): StickerId[] {
  const earned = new Set<StickerId>(p.biomesSeen.map((b) => BIOME_DEFS[b].sticker));
  if (p.stations >= 1) earned.add('station');
  if (p.nights >= 1) earned.add('night');
  return STICKERS.filter((id) => earned.has(id));
}
