import { describe, expect, it } from 'vitest';
import { GAME_TEXT } from '../../../src/i18n/game';
import { LOCALES } from '../../../src/i18n/locale';

/** Tous les textes d'un catalogue, par chemin ; une phrase composée, avec des valeurs neutres. */
function flatten(node: object, path = ''): [string, string][] {
  return Object.entries(node).flatMap(([key, value]: [string, unknown]): [string, string][] => {
    const at = `${path}${key}`;
    if (typeof value === 'string') return [[at, value]];
    if (typeof value === 'function') {
      const dated = at === 'photos.date' || at === 'photos.caption';
      const make = value as (...args: unknown[]) => string;
      return [[at, make(dated ? new Date(2026, 7, 1, 15, 5) : 7, 9)]];
    }
    return flatten(value as object, `${at}.`);
  });
}

/** Mêmes mots dans les deux langues, exprès. */
const SHARED = new Set([
  'menu.language',
  'menu.languages.fr',
  'menu.languages.en',
  'menu.photosButton',
  'menu.albumButton',
  'menu.minutes',
  'bindings.columns.action',
]);

describe('textes du jeu (addendum 1.0)', () => {
  it('aucun texte vide', () => {
    for (const locale of LOCALES) {
      for (const [path, text] of flatten(GAME_TEXT[locale])) {
        expect(text.trim(), `${locale} ${path}`).not.toBe('');
        expect(text, `${locale} ${path}`).not.toContain('undefined');
      }
    }
  });

  it('anglais : aucun texte resté en français', () => {
    const fr = new Map(flatten(GAME_TEXT.fr));
    const french = /[àâéèêëîïôùûç«»]|\b(?:le|la|les|des|une|dans|pour|avec)\b/i;
    for (const [path, text] of flatten(GAME_TEXT.en)) {
      if (SHARED.has(path)) continue;
      expect(text, path).not.toMatch(french);
      expect(text, path).not.toBe(fr.get(path));
    }
  });

  it('français : dates des photos, « 1er » pour le premier du mois', () => {
    const { date, caption } = GAME_TEXT.fr.photos;
    expect(date(new Date(2026, 10, 12))).toBe('12 novembre 2026');
    expect(date(new Date(2027, 0, 1))).toBe('1er janvier 2027');
    expect(date(new Date(2026, 7, 31))).toBe('31 août 2026');
    expect(caption(new Date(2026, 10, 12, 15, 30))).toBe('12 novembre 2026, 15 h 30');
    expect(caption(new Date(2027, 0, 1, 8, 5))).toBe('1er janvier 2027, 8 h 05');
  });

  it('anglais : dates des photos, heures de midi et de minuit', () => {
    const { date, caption } = GAME_TEXT.en.photos;
    expect(date(new Date(2027, 0, 1))).toBe('January 1, 2027');
    expect(caption(new Date(2026, 10, 12, 15, 30))).toBe('November 12, 2026, 3:30 pm');
    expect(caption(new Date(2027, 0, 1, 0, 5))).toBe('January 1, 2027, 12:05 am');
    expect(caption(new Date(2027, 0, 1, 12, 0))).toBe('January 1, 2027, 12:00 pm');
  });

  it('autocollants : le pluriel français', () => {
    expect(GAME_TEXT.fr.stickers.count(1, 30)).toMatch(/^1 autocollant sur 30/);
    expect(GAME_TEXT.fr.stickers.count(2, 30)).toMatch(/^2 autocollants sur 30/);
  });
});
