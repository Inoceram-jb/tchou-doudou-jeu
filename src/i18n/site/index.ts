import type { Locale } from '../locale';
import { SITE_EN } from './en';
import { SITE_FR, type SiteText } from './fr';

export type { SiteText };

/** Textes de la page d'accueil, par langue. */
export const SITE_TEXT: Readonly<Record<Locale, SiteText>> = { fr: SITE_FR, en: SITE_EN };
