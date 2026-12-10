import type { Locale } from '../locale';
import { GAME_EN } from './en';
import { GAME_FR, type GameText } from './fr';

export type { GameText };

/** Textes d'écran du jeu, par langue. */
export const GAME_TEXT: Readonly<Record<Locale, GameText>> = { fr: GAME_FR, en: GAME_EN };
