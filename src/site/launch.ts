/**
 * Page d'accueil ou jeu tout de suite (addendum 0.5 §3.2) : `?jouer` (l'application installée)
 * ou n'importe quel paramètre lu par `parseDebugParams` (e2e, `npm run capture`) démarre le jeu.
 * Module sans dépendance : la page s'affiche sans charger le jeu ni Three.js.
 */
export const GAME_PARAM_KEYS: readonly string[] = [
  'jouer',
  'debug',
  'seed',
  'timescale',
  'autodrive',
  'biome',
  'nodepot',
  'time',
  'hour',
  'event',
  'weather',
  'quality',
  'edu',
  'name',
  'copilot',
  'controls',
  'unlock',
  'stickers',
  'wagons',
  'letters',
  'session',
  'off',
  'view',
  'freeze',
  'advance',
  'scene',
  'hat',
  'home',
];

export function startsGameDirectly(search: string): boolean {
  const keys = [...new URLSearchParams(search).keys()];
  return keys.some((k) => GAME_PARAM_KEYS.includes(k));
}
