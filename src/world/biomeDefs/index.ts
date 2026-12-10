import type { BiomeId } from '../biomeIds';
import type { BiomeDefinition } from '../biomes';
import { candy } from './candy';
import { city } from './city';
import { countryside } from './countryside';
import { desert } from './desert';
import { forest } from './forest';
import { mountain } from './mountain';
import { sea } from './sea';

/** Un biome, un fichier (addendum 0.4 §4) ; `biomes.ts` réexporte cette table. */
export const BIOME_DEFS: Readonly<Record<BiomeId, BiomeDefinition>> = {
  countryside,
  forest,
  mountain,
  city,
  desert,
  sea,
  candy,
};
