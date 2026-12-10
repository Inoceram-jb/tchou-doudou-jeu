import type { Rng } from '../core/Rng';
import { BASE_COLORS, type BaseColor } from '../models/palette';

/** Couleurs de base dans l'ordre du cercle chromatique. */
const HUE_WHEEL: readonly BaseColor[] = ['tomato', 'orange', 'sun', 'apple', 'sky', 'violet'];

/** Écart sur le cercle chromatique : ≥ 2 = couleurs bien distinctes pour un enfant. */
function hueDistance(a: BaseColor, b: BaseColor): number {
  const d = Math.abs(HUE_WHEEL.indexOf(a) - HUE_WHEEL.indexOf(b));
  return Math.min(d, HUE_WHEEL.length - d);
}

/** Un biome rare et la largeur de sa bande : sa probabilité d'être proposé à un aiguillage. */
export interface RareBand<B extends string> {
  readonly biome: B;
  readonly rarity: number;
}

/**
 * Ce biome peut-il partir de cet aiguillage ? (La mer veut une voie assez haute à la pointe,
 * addendum 0.4 jalon C.)
 */
export type Here<B extends string> = (biome: B) => boolean;
const always = (): boolean => true;

/**
 * Biomes rares proposés aux aiguillages (addendum 0.4 §4). Les bandes sont fixes, dans l'ordre
 * de `BIOMES` : débloquer l'un ne déplace pas les autres. Générique sur l'id de biome pour être
 * testé sur des définitions de test.
 */
export class RareBiomeOffer<B extends string> {
  private offered: ReadonlySet<B> | null = null;
  private sure: B | null = null;

  constructor(private readonly bands: readonly RareBand<B>[]) {}

  /**
   * Biomes rares proposables (les débloqués). Le premier appel donne l'état chargé ; ensuite,
   * un biome nouveau dans la liste est un déblocage : le prochain aiguillage (sauf le 0) le
   * propose à coup sûr. Les rappels identiques ne changent rien.
   */
  set(ids: readonly B[]): void {
    const fresh = this.offered ? ids.find((id) => !this.offered?.has(id)) : undefined;
    if (fresh !== undefined) this.sure = fresh;
    this.offered = new Set(ids);
  }

  /**
   * Biome de la branche nouvelle de l'aiguillage `id`. `roll` ∈ [0, 1) vient de son sous-flux
   * `junction:<id>:rare` ; hors bande, dans la bande du biome courant ou d'un biome verrouillé,
   * c'est `habitual`, le biome de base tiré comme en 0.3. L'aiguillage 0 n'est jamais rare.
   */
  pick(id: number, roll: number, current: B, habitual: B, here: Here<B> = always): B {
    if (id === 0) return habitual;
    const sure = this.sure;
    // Un coup sûr que l'aiguillage ne peut pas offrir attend le suivant.
    if (sure === null || here(sure)) this.sure = null;
    if (sure !== null && sure !== current && here(sure)) return sure;
    let edge = 0;
    for (const band of this.bands) {
      edge += band.rarity;
      if (roll >= edge) continue;
      const open =
        band.biome !== current && (this.offered?.has(band.biome) ?? false) && here(band.biome);
      return open ? band.biome : habitual;
    }
    return habitual;
  }
}

export interface JunctionDraw<B extends string> {
  /** Couleurs des branches gauche et droite (bien distinctes). */
  readonly first: BaseColor;
  readonly second: BaseColor;
  /** Biome de la branche nouvelle ; l'autre garde le biome courant. */
  readonly other: B;
  /** La branche gauche garde le biome courant. */
  readonly keepLeft: boolean;
}

/**
 * Tirages d'un aiguillage (GDD §5.4, addendum 0.4 §4) sur le flux `junction:<id>`, dans l'ordre
 * de la 0.3 : les deux couleurs, le biome de base sur la liste figée `base` (toujours tiré, et
 * avant `chance`, sinon la branche gardée glisserait), le côté gardé. La rareté a son sous-flux.
 */
export function drawJunction<B extends string>(
  rng: Rng,
  id: number,
  current: B,
  base: readonly B[],
  rare: RareBiomeOffer<B>,
  here?: Here<B>,
): JunctionDraw<B> {
  const decide = rng.fork(`junction:${id}`);
  const first = decide.pick(BASE_COLORS);
  const second = decide.pick(BASE_COLORS.filter((c) => hueDistance(c, first) >= 2));
  const habitual = decide.pick(base.filter((b) => b !== current));
  const keepLeft = decide.chance(0.5);
  const roll = rng.fork(`junction:${id}:rare`).next();
  return { first, second, other: rare.pick(id, roll, current, habitual, here), keepLeft };
}
