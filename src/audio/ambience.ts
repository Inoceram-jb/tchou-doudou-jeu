import { BIOME_DEFS } from '../world/biomes';
import type { BiomeWeights } from '../world/biomeBlend';
import { BIOMES } from '../world/biomeIds';

/**
 * Couches d'ambiance (GDD §17.2) : oiseaux et vent (campagne), feuillage et ruisseau
 * (forêt), vent et cloches lointaines (montagne), rumeur douce et carillons (ville),
 * grillons la nuit ; la pluie, qui ne dépend d'aucun biome (`weatherAmbience`). Chaque couche a
 * un fichier CC0 facultatif et un repli synthétisé.
 */
export const AMBIENCE_LAYERS = [
  'birds',
  'wind',
  'leaves',
  'stream',
  'bells',
  'city',
  'chimes',
  'crickets',
  'rain',
  // La mer (addendum 0.4) : le ressac (jalon C), les mouettes (jalon D).
  'waves',
  'gulls',
] as const;
export type AmbienceLayer = (typeof AMBIENCE_LAYERS)[number];

export type AmbienceLevels = Partial<Record<AmbienceLayer, number>>;
export type AmbienceMix = Record<AmbienceLayer, number>;

/** Ambiance déclarée par un biome (`BiomeDefinition.ambience`) : niveaux de 0 à 1. */
export interface AmbienceDefinition {
  readonly day: AmbienceLevels;
  readonly night: AmbienceLevels;
}

export function newAmbienceMix(): AmbienceMix {
  const mix = {} as AmbienceMix;
  for (const layer of AMBIENCE_LAYERS) mix[layer] = 0;
  return mix;
}

/**
 * Niveaux des couches sous la loco : mélange des biomes (mêmes poids que les couleurs du
 * monde) puis du jour et de la nuit (`nightness` de 0 à 1). Sans biome (dépôt) : silence.
 */
export function ambienceMix(
  weights: BiomeWeights,
  nightness: number,
  out: AmbienceMix,
): AmbienceMix {
  const n = Math.min(1, Math.max(0, nightness));
  for (const layer of AMBIENCE_LAYERS) {
    let level = 0;
    for (const biome of BIOMES) {
      const w = weights[biome];
      if (w <= 0) continue;
      const def = BIOME_DEFS[biome].ambience;
      level += w * ((def.day[layer] ?? 0) * (1 - n) + (def.night[layer] ?? 0) * n);
    }
    out[layer] = Math.min(1, Math.max(0, level));
  }
  return out;
}

/** Niveau de la couche de pluie au plus fort de l'averse (0,6 couvrait les voix). */
const RAIN_LEVEL = 0.32;
/** Ce qu'il reste des oiseaux sous un ciel tout à fait couvert. */
const BIRDS_UNDER_CLOUDS = 0.3;

/**
 * La météo par-dessus le mélange des biomes (addendum 0.3 §4), sur place : la couche de pluie
 * suit les gouttes (`rain` de 0 à 1 ; la neige est silencieuse, elle n'en donne pas), les oiseaux
 * baissent quand le ciel se couvre (`cover` de 0 à 1).
 */
export function weatherAmbience(mix: AmbienceMix, rain: number, cover: number): AmbienceMix {
  mix.rain = RAIN_LEVEL * Math.min(1, Math.max(0, rain));
  mix.birds *= 1 - (1 - BIRDS_UNDER_CLOUDS) * Math.min(1, Math.max(0, cover));
  return mix;
}
