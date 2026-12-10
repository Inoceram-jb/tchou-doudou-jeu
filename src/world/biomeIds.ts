/**
 * Les 4 biomes de la V0.1 (GDD §5.6), puis les biomes rares de la 0.4, **toujours en fin** :
 * les sommes pondérées gardent leur ordre (`blendOf`). Ajouter un biome = un id + une
 * `BiomeDefinition`.
 */
export const BIOMES = [
  'countryside',
  'forest',
  'mountain',
  'city',
  'desert',
  'sea',
  'candy',
] as const;
export type BiomeId = (typeof BIOMES)[number];
