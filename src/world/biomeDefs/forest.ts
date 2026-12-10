import type { BiomeDefinition } from '../biomes';

export const forest: BiomeDefinition = {
  id: 'forest',
  sky: '#9FD6E8',
  fog: '#A9D7C6',
  ground: { low: '#5FAE5A', high: '#4E9A4F', pattern: 'forest' },
  terrain: { amplitude: 4, scale: 70 },
  decor: [
    { kind: 'pineTree', weight: 6 },
    { kind: 'roundTree', weight: 3 },
    { kind: 'bush', weight: 2 },
    { kind: 'mushroom', weight: 1.2 },
    { kind: 'mossRock', weight: 1.2 },
    { kind: 'flowers', weight: 0.8 },
    { kind: 'cabin', weight: 0.3 },
  ],
  density: 6,
  fences: 0,
  trackElevation: 3,
  features: [{ kind: 'bridge', weight: 3 }],
  tunnelMound: 'grass',
  hills: { height: 30, color: '#4C9460', peaks: false },
  ambience: {
    // Feuillage en bouffées espacées, plus bas qu'en M4 (retour de recette : fatigant).
    day: { leaves: 0.5, stream: 0.4, birds: 0.5 },
    night: { crickets: 0.6, leaves: 0.3, stream: 0.3 },
  },
  music: { day: 'forest_day', night: 'forest_night' },
  icon: '🌲',
  sticker: 'forest',
  agents: { bird: 2, deer: 3, rabbit: 2, owl: 2 },
  events: { balloon: 2, plane: 2, shootingStar: 3 },
  // Action « vache » du copilote : des cerfs (0.4.1 B4).
  herdKind: 'deer',
  countAnimals: ['rabbit', 'deer'],
  fireflies: 1,
  canWater: true,
  fireworks: false,
  sunGlow: 0,
  precipitation: 'rain',
  rarity: 0,
};
