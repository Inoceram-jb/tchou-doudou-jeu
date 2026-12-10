/**
 * Scènes de la référence visuelle (addendum 0.1.1 §A3) : chaque biome de jour et de nuit,
 * le dépôt, un aiguillage, une gare et la galerie. Toutes figées (`freeze=1`) : la logique
 * avance de `advance` secondes en pas fixes, puis plus rien ne bouge.
 */
export interface VisualScene {
  readonly name: string;
  readonly params: string;
}

const BIOMES = ['countryside', 'forest', 'mountain', 'city'] as const;
const FROZEN = 'seed=7&quality=0&freeze=1';

export const VISUAL_SCENES: readonly VisualScene[] = [
  ...BIOMES.flatMap((biome) => [
    { name: `${biome}-day`, params: `${FROZEN}&nodepot&biome=${biome}&hour=12&advance=2` },
    { name: `${biome}-night`, params: `${FROZEN}&nodepot&biome=${biome}&hour=24&advance=2` },
  ]),
  { name: 'depot', params: `${FROZEN}&hour=12&advance=2` },
  // Instants trouvés par `scripts/find-moments.ts 7` : bulle d'aiguillage à 13,3 s, gare en vue
  // à 40,5 s.
  { name: 'junction', params: `${FROZEN}&autodrive&hour=12&advance=15` },
  { name: 'station', params: `${FROZEN}&autodrive&hour=12&advance=42` },
  { name: 'gallery', params: 'scene=gallery' },
];
