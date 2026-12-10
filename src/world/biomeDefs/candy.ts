import type { BiomeDefinition } from '../biomes';

/**
 * Le pays des Bonbons (addendum 0.4, jalon E), biome rare **à débloquer** (surprise
 * `candyLand` : le train a vu la mer et le désert). Ciel rose, sol en damier pastel, sucettes
 * géantes, sucres d'orge, boules de gomme, guimauves, maisons en pain d'épices, oursons en
 * gomme. Image de référence : `docs/ref-visuelle-etude/biome-bonbon-1.jpg`.
 */
export const candy: BiomeDefinition = {
  id: 'candy',
  // Rose clair : assez lumineux pour que le ciel couvert de l'averse le voile (addendum 0.3 §4).
  sky: '#F7B6DF',
  fog: '#F8C8E6',
  // Damier rose, jaune et bleu ciel (`low`, `high` et la 3e case, dans `terrain.ts`).
  ground: { low: '#FF9EC8', high: '#FFDF6B', pattern: 'candy' },
  terrain: { amplitude: 3.5, scale: 70 },
  decor: [
    { kind: 'lollipops', weight: 3 },
    { kind: 'swirlLollipop', weight: 2.5 },
    { kind: 'gumdrops', weight: 2.5 },
    { kind: 'peppermint', weight: 2 },
    { kind: 'candyCane', weight: 1.5 },
    { kind: 'marshmallows', weight: 1.2 },
    { kind: 'gingerbread', weight: 0.6 },
    // Lieu remarquable (autocollant), aussi rare au kilomètre que l'oasis du désert.
    { kind: 'caramelPond', weight: 0.22 },
  ],
  density: 2.8,
  fences: 0,
  trackElevation: 1.5,
  features: [
    { kind: 'bridge', weight: 1.5 },
    { kind: 'tunnel', weight: 1 },
  ],
  // Le pont enjambe une rivière de chocolat (image de référence).
  waterColor: '#7A4325',
  // Le tunnel traverse un gâteau d'anniversaire (image de référence).
  tunnelMound: 'cake',
  // Des collines de guimauve rose à l'horizon, sans pics.
  hills: { height: 16, color: '#F6A6CB', peaks: false },
  ambience: {
    day: { birds: 0.6, wind: 0.15 },
    night: { crickets: 0.5 },
  },
  // Pistes du biome (Lyria, prompts : `docs/audio/prompts.md`) ; le repli sert si un fichier manque.
  music: {
    day: 'candy_day',
    night: 'candy_night',
    fallback: { day: 'countryside_day', night: 'countryside_night' },
  },
  icon: '🍭',
  sticker: 'candy',
  agents: { gummyBear: 3, bird: 1, child: 0.8 },
  events: { balloon: 3, herd: 3, plane: 2, shootingStar: 4 },
  herdKind: 'gummyBear',
  countAnimals: ['gummyBear'],
  fireflies: 0.6,
  canWater: true,
  // La citerne y fait pousser des petites sucettes.
  sprouts: 'lollipops',
  // C'est la fête : les feux d'artifice la nuit, une fois la surprise `cityFireworks` venue.
  fireworks: true,
  sunGlow: 0,
  // L'averse est une pluie de vermicelles colorés, puis l'arc-en-ciel.
  precipitation: 'sprinkles',
  rarity: 0.15,
  lockedBy: 'candyLand',
};
