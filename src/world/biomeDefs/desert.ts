import type { BiomeDefinition } from '../biomes';

/**
 * Désert (addendum 0.4, jalon B), biome rare : dunes de sable ridé, cactus, oasis, tentes
 * rayées, pyramides au loin, chameaux en caravane et fennecs. Jamais d'averse ; la citerne y
 * fait pousser des fleurs. Le sable, doré, ne se confond ni avec le blé ni avec la ville.
 */
export const desert: BiomeDefinition = {
  id: 'desert',
  sky: '#8FCDF3',
  fog: '#F2DDB3',
  // Un peu plus jaune de jour (0.4 R), sans rejoindre le blé (#EBC867).
  ground: { low: '#E8AE50', high: '#F4C362', pattern: 'dunes' },
  terrain: { amplitude: 4.5, scale: 75 },
  decor: [
    { kind: 'cactus', weight: 4 },
    { kind: 'smallCactus', weight: 3 },
    { kind: 'dryBush', weight: 3 },
    { kind: 'redRock', weight: 2 },
    { kind: 'palm', weight: 1.2 },
    { kind: 'tent', weight: 0.8 },
    { kind: 'oasis', weight: 0.35 },
    { kind: 'pyramid', weight: 0.15 },
  ],
  density: 1.8,
  fences: 0,
  trackElevation: 2,
  features: [{ kind: 'tunnel', weight: 1 }],
  tunnelMound: 'redButte',
  // Des dunes à l'horizon, sur la couche des collines, sans pics.
  hills: { height: 24, color: '#EDC168', peaks: false },
  ambience: {
    day: { wind: 0.6 },
    night: { wind: 0.35, crickets: 0.3 },
  },
  // Piste empruntée tant que le désert n'a pas les siennes (prompts : docs/audio/prompts.md).
  music: {
    day: 'desert_day',
    night: 'desert_night',
    fallback: { day: 'countryside_day', night: 'countryside_night' },
  },
  icon: '🌵',
  sticker: 'desert',
  agents: { camel: 3, fennec: 2, bird: 1 },
  events: { balloon: 2, herd: 3, plane: 2, shootingStar: 4 },
  herdKind: 'camel',
  countAnimals: ['camel'],
  fireflies: 0,
  canWater: true,
  fireworks: false,
  sunGlow: 1,
  precipitation: 'none',
  rarity: 0.15,
};
