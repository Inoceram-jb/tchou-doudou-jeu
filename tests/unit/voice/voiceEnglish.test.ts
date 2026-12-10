import { describe, expect, it } from 'vitest';
import { LOCALES } from '../../../src/i18n/locale';
import {
  countLine,
  foundItLine,
  houseLine,
  letterNameLine,
  lineText,
  usesName,
  VOICE_LINES,
  VOICE_TEXT,
  whereIsLine,
  type LineKey,
} from '../../../src/voice/voiceLines';

const KEYS = Object.keys(VOICE_LINES) as LineKey[];
const en = (key: LineKey, name?: string): string =>
  lineText(key, name === undefined ? {} : { name }, 'en');

describe('Répliques en anglais (addendum 1.0 C)', () => {
  it('chaque réplique a son texte dans chaque langue, et rien de plus', () => {
    for (const locale of LOCALES) {
      expect(Object.keys(VOICE_TEXT[locale]).sort()).toEqual([...KEYS].sort());
      for (const key of KEYS) expect(VOICE_TEXT[locale][key].trim(), key).not.toBe('');
    }
  });

  it('aucun reste de français, ni accent, ni espace avant la ponctuation', () => {
    const french = /[àâéèêëîïôùûç’]| [!?:]|\b(?:le|la|les|un|une|des|voie)\b/i;
    for (const key of KEYS) expect(VOICE_TEXT.en[key], key).not.toMatch(french);
  });

  it('le prénom est dans les mêmes répliques dans toutes les langues', () => {
    for (const locale of LOCALES) {
      for (const key of KEYS) {
        expect(VOICE_TEXT[locale][key].includes('{name}'), `${locale} ${key}`).toBe(usesName(key));
      }
    }
  });

  it('sans prénom, la phrase reste propre', () => {
    expect(en('hello')).toBe('Hello!');
    expect(en('hello', 'Zoé')).toBe('Hello, Zoé!');
    expect(en('goodnight')).toBe(en('goodnightNoName'));
    expect(en('goodnight', 'Zoé')).toContain(', Zoé!');
    for (const key of KEYS) {
      expect(en(key), key).not.toMatch(/\{name\}|,!|\s{2}|\s!/);
    }
  });

  it('couleurs, bâtiments et comptages : la grammaire anglaise', () => {
    expect(en(whereIsLine('house', 'tomato'))).toBe(
      'Where is the red house? Blow the whistle when you see it!',
    );
    expect(en(foundItLine('chalet', 'sky'))).toBe('There it is, the blue chalet!');
    expect(en(houseLine('building', 'violet'))).toBe('The purple building!');
    expect(en(countLine('sheep', 3)!)).toBe('Three sheep!');
    expect(en(countLine('deer', 2)!)).toBe('Two deer!');
    expect(en(countLine('cow', 5)!)).toBe('Five cows!');
    expect(en(letterNameLine('L')!, 'Léon')).toBe('L is for Léon!');
    expect(en('wagons_1')).toBe('One wagon!');
    expect(en('passengers_6')).toBe('Six passengers!');
  });

  it('sans langue précisée : le français', () => {
    expect(lineText('letsgo', {})).toBe('En route !');
  });
});
