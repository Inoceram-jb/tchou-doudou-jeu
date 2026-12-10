/**
 * Langue de la page et du jeu (addendum 1.0). Module sans dépendance : la page d'accueil le lit
 * sans charger le jeu. Ajouter une langue : ici, puis un catalogue que le typage réclame.
 */
export const LOCALES = ['fr', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

/** Le nom de chaque langue, dans cette langue. */
export const LOCALE_NAMES: Readonly<Record<Locale, string>> = { fr: 'Français', en: 'English' };

export const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);

/** Langue du navigateur : anglais si la préférée commence par `en`, sinon français. */
export function detectLocale(languages: readonly string[]): Locale {
  return languages[0]?.toLowerCase().startsWith('en') ? 'en' : 'fr';
}

export const browserLocale = (): Locale => detectLocale(navigator.languages);

/** `?lang=fr|en` ; ne lance pas le jeu (absent de `GAME_PARAM_KEYS`). */
export function localeFromSearch(search: string): Locale | null {
  const lang = new URLSearchParams(search).get('lang');
  return isLocale(lang) ? lang : null;
}

/** Dans l'ordre : `?lang`, le choix enregistré, la langue du navigateur. */
export function resolveLocale(from: {
  search: string;
  saved: Locale | null;
  languages: readonly string[];
}): Locale {
  return localeFromSearch(from.search) ?? from.saved ?? detectLocale(from.languages);
}
