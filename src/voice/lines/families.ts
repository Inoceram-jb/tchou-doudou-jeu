/**
 * Familles de répliques (lettres, couleurs, bâtiments, comptages) : leurs clés, communes à toutes
 * les langues ; chaque langue donne sa grammaire (addendum 1.0 C). Aucun import : ce module se
 * charge aussi sous Node (`scripts/voice-sheet.ts`).
 */
const LETTERS = [
  ...['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M'],
  ...['N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'],
] as const;
export type Letter = (typeof LETTERS)[number];

/** Couleurs, par le nom qu'elles ont dans les clés (anglais, indépendant de la langue). */
const COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple'] as const;
export type ColorKey = (typeof COLORS)[number];

/**
 * Noms vocaux des bâtiments (addendum 0.1.1, V1) : ceux que le défi « Où est… ? » cherche et
 * que le copilote touche. La voix dit « l'immeuble rouge », pas « la maison rouge », en ville.
 */
export const CHALLENGE_OBJECTS = ['house', 'building', 'farm', 'chalet', 'cabin'] as const;
export type ChallengeObject = (typeof CHALLENGE_OBJECTS)[number];

/** Animaux du défi « Combien ? » (campagne, forêt, désert, Bonbons). */
export const COUNT_ANIMALS = [
  'sheep',
  'cow',
  'chicken',
  'rabbit',
  'deer',
  'camel',
  'gummyBear',
] as const;
export type CountAnimal = (typeof COUNT_ANIMALS)[number];

/** Taille d'un groupe à compter. */
export const COUNT_RANGE: readonly [number, number] = [2, 5];
const COUNTS = [2, 3, 4, 5] as const;
export type CountN = (typeof COUNTS)[number];

/** Comment une langue dit chaque famille. */
export interface LineGrammar {
  /** « D ! » : le nom de la lettre, bien articulé. */
  letter(letter: Letter): string;
  /** « D comme {name} ! » (ballon-lettre de l'album du prénom). */
  letterName(letter: Letter): string;
  /** « Où est la maison rouge ? Siffle quand tu la vois ! » */
  whereIs(object: ChallengeObject, color: ColorKey): string;
  /** « La voilà, la maison rouge ! » */
  foundIt(object: ChallengeObject, color: ColorKey): string;
  /** « La maison rouge ! » : copilote, « toucher le monde » (GDD §11). */
  house(object: ChallengeObject, color: ColorKey): string;
  /** « Trois moutons ! » */
  count(animal: CountAnimal, n: CountN): string;
}

export type FamilyKey =
  | `letter_${Letter}`
  | `letter_name_${Letter}`
  | `whereIs_${ChallengeObject}_${ColorKey}`
  | `foundIt_${ChallengeObject}_${ColorKey}`
  | `${ChallengeObject}_${ColorKey}`
  | `count_${CountAnimal}_${CountN}`;

/** Toutes les répliques des familles, dites avec la grammaire d'une langue. */
export function familyLines(g: LineGrammar): Record<FamilyKey, string> {
  const pairs = CHALLENGE_OBJECTS.flatMap((o) => COLORS.map((c) => [o, c] as const));
  return Object.fromEntries([
    ...LETTERS.map((l) => [`letter_${l}`, g.letter(l)]),
    ...LETTERS.map((l) => [`letter_name_${l}`, g.letterName(l)]),
    ...pairs.flatMap(([o, c]) => [
      [`whereIs_${o}_${c}`, g.whereIs(o, c)],
      [`foundIt_${o}_${c}`, g.foundIt(o, c)],
    ]),
    ...pairs.map(([o, c]) => [`${o}_${c}`, g.house(o, c)]),
    ...COUNT_ANIMALS.flatMap((a) => COUNTS.map((n) => [`count_${a}_${n}`, g.count(a, n)])),
  ]) as Record<FamilyKey, string>;
}
