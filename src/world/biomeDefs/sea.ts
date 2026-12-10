import type { BiomeDefinition } from '../biomes';
import { SEA_BRIDGE_MIN_Y, SEA_ENTRY_MIN_Y, SEA_FLOOR } from '../sea';

/**
 * La mer (addendum 0.4, jalon C), biome rare, un peu plus que le désert : un archipel. La voie
 * saute d'île en île sur de longs ponts de bois ; les îles naissent sous la voie (et quelques
 * îlots au large, du relief qui émerge). Le port, les bateaux, les dauphins et les mouettes
 * viennent au jalon D.
 */
export const sea: BiomeDefinition = {
  id: 'sea',
  sky: '#86D3F7',
  fog: '#BDE7F6',
  // `low` : la mer au loin (le sol de repli, au-delà des chunks) ; `high` : l'herbe des îles.
  ground: { low: '#2C9AD6', high: '#86CF5E', pattern: 'sea' },
  // Un fond vers −6 m, d'où émergent çà et là des îlots.
  terrain: { amplitude: 7, scale: 55, base: SEA_FLOOR - 0.6 },
  decor: [
    { kind: 'palm', weight: 4 },
    { kind: 'bush', weight: 2.5 },
    { kind: 'roundTree', weight: 1.2 },
    { kind: 'flowers', weight: 1.5 },
    { kind: 'rock', weight: 1.2 },
    { kind: 'cabin', weight: 0.5 },
  ],
  density: 3.2,
  fences: 0,
  trackElevation: 0,
  features: [{ kind: 'seaBridge', weight: 1 }],
  // Le port ouvre chaque visite (jalon D), puis les ponts. Des îles de 20 à 64 m entre deux
  // ponts (70 m au jalon C, avant le port) : au moins 35 % de la voie en mer est sur un pont.
  featureRules: {
    spacing: [20, 64],
    inBranchFrom: 110,
    minTrackY: SEA_BRIDGE_MIN_Y,
    opening: 'harbour',
  },
  // Une voie qui arrive plus bas passerait sous l'eau : la mer n'est pas proposée là.
  entryMinY: SEA_ENTRY_MIN_Y,
  tunnelMound: 'grass',
  // Horizon bas et bleu-vert : des îles lointaines.
  hills: { height: 6, color: '#5DB7A6', peaks: false },
  ambience: {
    day: { waves: 0.7, wind: 0.3, gulls: 0.55, birds: 0.1 },
    night: { waves: 0.5, crickets: 0.2 },
  },
  // Pistes du biome (Lyria, prompts : `docs/audio/prompts.md`) ; le repli sert si un fichier manque.
  music: {
    day: 'sea_day',
    night: 'sea_night',
    fallback: { day: 'countryside_day', night: 'countryside_night' },
  },
  icon: '🏝️',
  sticker: 'sea',
  // Sur les îles : des enfants et leurs chiens à la plage, des chèvres, des oiseaux ; au large,
  // des bateaux ; dans le ciel, des mouettes (jalon D, avec celles et ceux du port).
  agents: { bird: 1.4, child: 1, dog: 1, goat: 0.6, boat: 1.4, gull: 1.2 },
  // Les dauphins, devant un pont de mer, le plus souvent possible (jalon D).
  events: { balloon: 2, plane: 2, shootingStar: 4, dolphins: 6 },
  herdKind: 'sheep',
  countAnimals: [],
  fireflies: 0,
  canWater: true,
  fireworks: false,
  sunGlow: 0,
  // Le Soleil met ses lunettes de soleil : vacances à la cool (jalon D).
  sunShades: 1,
  precipitation: 'rain',
  // ≈ 1 fois sur 14 aiguillages : 0,08 prévu, relevé pour compenser `entryMinY`.
  rarity: 0.1,
};
