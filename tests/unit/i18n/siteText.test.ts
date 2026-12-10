import { describe, expect, it } from 'vitest';
import { LOCALES } from '../../../src/i18n/locale';
import { SITE_TEXT } from '../../../src/i18n/site';

/** Tous les textes d'un catalogue, par chemin (`tips.lock.title`). */
function flatten(node: object, path = ''): [string, string][] {
  return Object.entries(node).flatMap(([key, value]: [string, unknown]) =>
    typeof value === 'string'
      ? [[`${path}${key}`, value] as [string, string]]
      : flatten(value as object, `${path}${key}.`),
  );
}

describe('textes de la page (addendum 1.0)', () => {
  it('aucun texte vide', () => {
    for (const locale of LOCALES) {
      for (const [path, text] of flatten(SITE_TEXT[locale])) {
        expect(text.trim(), `${locale} ${path}`).not.toBe('');
      }
    }
  });

  it('anglais : aucun texte resté en français', () => {
    const fr = new Map(flatten(SITE_TEXT.fr));
    const french = /[àâéèêëîïôùûç«»]|\b(?:le|la|les|des|une|dans|pour|avec)\b/i;
    for (const [path, text] of flatten(SITE_TEXT.en)) {
      expect(text, path).not.toMatch(french);
      expect(text, path).not.toBe(fr.get(path));
    }
  });
});
