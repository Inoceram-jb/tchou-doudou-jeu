import type { Locale } from '../i18n/locale';
import type { BaseColor } from '../models/palette';
import { VOICE_EN } from './lines/en.ts';
import {
  COUNT_RANGE,
  type ChallengeObject,
  type ColorKey,
  type CountAnimal,
} from './lines/families.ts';
import { VOICE_FR, type LineKey, type VoiceLines } from './lines/fr.ts';

// Extensions `.ts` : `scripts/voice-sheet.ts` charge ce module tel quel sous Node.
export {
  CHALLENGE_OBJECTS,
  COUNT_ANIMALS,
  COUNT_RANGE,
  type ChallengeObject,
  type CountAnimal,
} from './lines/families.ts';
export type { LineKey };

/**
 * Catalogue des répliques (GDD §17.3) : des clés indépendantes de la langue, un texte par langue
 * (`lines/`, addendum 1.0). Le français fait foi.
 */
export const VOICE_LINES: VoiceLines = VOICE_FR;
export const VOICE_TEXT: Readonly<Record<Locale, VoiceLines>> = { fr: VOICE_FR, en: VOICE_EN };

/** Nom de chaque couleur de base dans les clés. */
const COLOR_KEYS = {
  tomato: 'red',
  sky: 'blue',
  sun: 'yellow',
  apple: 'green',
  orange: 'orange',
  violet: 'purple',
} as const satisfies Record<BaseColor, ColorKey>;

export interface LineParams {
  readonly name?: string;
}

/** Réplique de couleur de voie pour chaque couleur de base. */
export const TRACK_LINE: Readonly<Record<BaseColor, LineKey>> = {
  tomato: 'track_red',
  sky: 'track_blue',
  sun: 'track_yellow',
  apple: 'track_green',
  orange: 'track_orange',
  violet: 'track_purple',
};

/** Réplique courte d'une couleur (dépôt : « Rouge ! »). */
export const COLOR_LINE: Readonly<Record<BaseColor, LineKey>> = {
  tomato: 'color_red',
  sky: 'color_blue',
  sun: 'color_yellow',
  apple: 'color_green',
  orange: 'color_orange',
  violet: 'color_purple',
};

const WAGON_COUNT_LINES: readonly LineKey[] = [
  'wagons_1',
  'wagons_2',
  'wagons_3',
  'wagons_4',
  'wagons_5',
  'wagons_6',
  'wagons_7',
  'wagons_8',
];

/** « Trois wagons ! » pour 1 à 8 wagons, sinon `null`. */
export const wagonCountLine = (count: number): LineKey | null =>
  WAGON_COUNT_LINES[count - 1] ?? null;

const NUMBER_LINES: readonly LineKey[] = [
  'n1',
  'n2',
  'n3',
  'n4',
  'n5',
  'n6',
  'n7',
  'n8',
  'n9',
  'n10',
];

/** « Trois ! » pour 1 à 10, sinon `null`. */
export const numberLine = (n: number): LineKey | null => NUMBER_LINES[n - 1] ?? null;

/** « D ! » pour une lettre de A à Z, sinon `null`. */
export const letterLine = (letter: string): LineKey | null =>
  /^[A-Z]$/.test(letter) ? (`letter_${letter}` as LineKey) : null;

/** « D comme {name} ! » pour une lettre de A à Z, sinon `null`. */
export const letterNameLine = (letter: string): LineKey | null =>
  /^[A-Z]$/.test(letter) ? (`letter_name_${letter}` as LineKey) : null;

/** « Trois passagers ! » pour 1 à 6, sinon `null`. */
export const passengersLine = (n: number): LineKey | null =>
  Number.isInteger(n) && n >= 1 && n <= 6 ? (`passengers_${n}` as LineKey) : null;

/** « Où est la maison rouge ? Siffle quand tu la vois ! » */
export const whereIsLine = (object: ChallengeObject, color: BaseColor): LineKey =>
  `whereIs_${object}_${COLOR_KEYS[color]}`;

/** « La voilà, la maison rouge ! » */
export const foundItLine = (object: ChallengeObject, color: BaseColor): LineKey =>
  `foundIt_${object}_${COLOR_KEYS[color]}`;

/** « La maison jaune ! », « L'immeuble bleu ! » (bâtiment touché par le copilote). */
export const houseLine = (object: ChallengeObject, color: BaseColor): LineKey =>
  `${object}_${COLOR_KEYS[color]}`;

/** « On compte ? » */
export const howManyLine = (): LineKey => 'howMany';

/** « Trois moutons ! » pour 2 à 5 animaux, sinon `null`. */
export const countLine = (animal: CountAnimal, n: number): LineKey | null =>
  Number.isInteger(n) && n >= COUNT_RANGE[0] && n <= COUNT_RANGE[1]
    ? (`count_${animal}_${n}` as LineKey)
    : null;

/**
 * Clip sans prénom d'une réplique avec lui (addendum 0.6 Q5) : joué quand le prénom n'est pas
 * celui des clips, ou sans prénom (addendum 0.9 ; sinon, la synthèse dit le prénom).
 */
export const NO_NAME_LINE: Partial<Record<LineKey, LineKey>> = {
  hello: 'helloNoName',
  albumComplete: 'albumCompleteNoName',
  alphabetComplete: 'alphabetCompleteNoName',
  bravoName: 'bravo',
  goodnight: 'goodnightNoName',
};

/** La réplique contient-elle le prénom ? (Son clip a été enregistré avec un prénom précis.) */
export const usesName = (key: LineKey): boolean => VOICE_LINES[key].includes('{name}');

/** Sans prénom : la phrase sans lui (« Bonjour ! », « Hello! »). */
export function lineText(key: LineKey, params: LineParams, locale: Locale = 'fr'): string {
  const name = params.name?.trim();
  const text = VOICE_TEXT[locale][key];
  return name ? text.replaceAll('{name}', name) : text.replaceAll(/,? \{name\}/g, '');
}
