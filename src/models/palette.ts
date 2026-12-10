/** Palette de base (GDD §18) et teintes d'appoint du style jouet en bois. */
export const PALETTE = {
  tomato: '#E5484D',
  sky: '#3E8EDE',
  sun: '#FFC53D',
  apple: '#46A758',
  orange: '#F76B15',
  violet: '#8E4EC6',
  woodLight: '#E8C9A0',
  woodGroove: '#C49A6C',
  woodDark: '#8B5A2B',
  cream: '#F6EAD4',
  ink: '#2A2733',
  charcoal: '#3D3B47',
  window: '#2E4466',
  skin: '#F2C9A0',
  white: '#FFFFFF',
  grass: '#8FD16A',
  skyBackground: '#A8DCF7',
  leaf: '#5DBB63',
  pine: '#2F8A57',
} as const;

/** Les 6 couleurs de base, choisies pour les branches d'aiguillage et les wagons. */
export const BASE_COLORS = ['tomato', 'sky', 'sun', 'apple', 'orange', 'violet'] as const;
export type BaseColor = (typeof BASE_COLORS)[number];
