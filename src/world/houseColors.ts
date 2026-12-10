import { Color } from 'three';
import { wallColor, type DecorKind } from '../models/decor';
import { PALETTE, type BaseColor } from '../models/palette';
import type { ChallengeObject } from '../voice/voiceLines';

/** Façades pastel des immeubles (teinte par instance du décor). */
export const PASTELS: readonly string[] = [
  '#F7B8C4',
  '#B8E0F7',
  '#FFE3A3',
  '#C8EBC0',
  '#E2CFF5',
  '#FFD0B0',
];

/**
 * Couleur de base que la voix peut nommer pour chaque pastel. Le rose n'en a pas : on ne dit
 * pas « rouge » à un enfant qui apprend ses couleurs.
 */
const PASTEL_NAMES: readonly (BaseColor | null)[] = [
  null,
  'sky',
  'sun',
  'apple',
  'violet',
  'orange',
];

/** Index du pastel d'une instance, à partir de sa teinte (0 à 1). */
export const pastelIndex = (tint: number): number =>
  Math.floor(tint * PASTELS.length) % PASTELS.length;

/**
 * Nom vocal de chaque bâtiment du décor (addendum 0.1.1, V1) : ce que le copilote touche et ce
 * que le défi « Où est… ? » cherche. La voix dit « l'immeuble rouge » en ville, pas « la maison ».
 */
const VOCAL_NAMES: Partial<Record<DecorKind, ChallengeObject>> = {
  farmhouse: 'house',
  barn: 'farm',
  cabin: 'cabin',
  chalet: 'chalet',
  building: 'building',
  tallBuilding: 'building',
};

/** Nom vocal de ce décor, ou `null` (arbre, moulin, lampadaire… : la voix ne le nomme pas). */
export const vocalName = (kind: DecorKind): ChallengeObject | null => VOCAL_NAMES[kind] ?? null;

/** Un bâtiment du décor : touché par le copilote, il clignote (les autres objets font boing). */
export const isHouse = (kind: DecorKind): boolean => vocalName(kind) !== null;

/**
 * Couleur que la voix dit quand on touche ce bâtiment : celle de ses murs (retour de recette :
 * une ferme blanche au toit rouge n'est pas « la maison rouge »), ou `null` (bois, crème, rose).
 */
export function houseColor(kind: DecorKind, tint: number): BaseColor | null {
  switch (kind) {
    case 'barn':
      return 'tomato';
    case 'building':
    case 'tallBuilding':
      return PASTEL_NAMES[pastelIndex(tint)] ?? null;
    default:
      return null;
  }
}

const wall = new Color();

/**
 * Teinte par instance qui repeint les murs de ce bâtiment en `color` (défi « Où est… ? ») : la
 * teinte multiplie la couleur du modèle, donc on divise par celle des murs. Écrit dans `out`.
 */
export function repaintTint(kind: DecorKind, color: BaseColor, out: Color): Color {
  wall.set(wallColor(kind));
  out.set(PALETTE[color]);
  out.r /= Math.max(wall.r, 1e-3);
  out.g /= Math.max(wall.g, 1e-3);
  out.b /= Math.max(wall.b, 1e-3);
  return out;
}
