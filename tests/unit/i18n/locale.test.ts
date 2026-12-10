import { describe, expect, it } from 'vitest';
import { detectLocale, localeFromSearch, resolveLocale } from '../../../src/i18n/locale';
import { saveLocale, savedLocale } from '../../../src/i18n/savedLocale';
import { migrate } from '../../../src/save/migrations';
import { RECORDED_NAME, SAVE_KEY, SCHEMA_VERSION } from '../../../src/save/schema';

/** Un `localStorage` en mémoire. */
function memory(initial?: string) {
  const items = new Map<string, string>(initial === undefined ? [] : [[SAVE_KEY, initial]]);
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    json: () => JSON.parse(items.get(SAVE_KEY) ?? 'null') as Record<string, unknown>,
  };
}

describe('choix de la langue (addendum 1.0 §1)', () => {
  it('langue du navigateur : anglais si la première commence par « en », sinon français', () => {
    expect(detectLocale(['en-US', 'fr'])).toBe('en');
    expect(detectLocale(['EN'])).toBe('en');
    expect(detectLocale(['fr-CA', 'en'])).toBe('fr');
    expect(detectLocale(['de-DE', 'en'])).toBe('fr');
    expect(detectLocale([])).toBe('fr');
  });

  it('?lang : une langue connue, sinon rien', () => {
    expect(localeFromSearch('?lang=en')).toBe('en');
    expect(localeFromSearch('?lang=es')).toBeNull();
    expect(localeFromSearch('')).toBeNull();
  });

  it('?lang l’emporte sur la sauvegarde, qui l’emporte sur le navigateur', () => {
    const languages = ['en-GB'];
    expect(resolveLocale({ search: '?lang=en', saved: 'fr', languages })).toBe('en');
    expect(resolveLocale({ search: '', saved: 'fr', languages })).toBe('fr');
    expect(resolveLocale({ search: '', saved: null, languages })).toBe('en');
  });
});

describe('langue dans la sauvegarde (addendum 1.0 §3)', () => {
  it('automatique par défaut, une valeur inconnue aussi', () => {
    expect(migrate(null).settings.locale).toBeNull();
    expect(migrate({ schemaVersion: 7, settings: {} }).settings.locale).toBeNull();
    expect(migrate({ settings: { locale: 'es' } }).settings.locale).toBeNull();
    expect(migrate({ settings: { locale: 'en' } }).settings.locale).toBe('en');
  });

  it('la page écrit le choix et garde tout le reste, version comprise', () => {
    const storage = memory(
      '{"schemaVersion":5,"settings":{"playerName":"Léa"},"progress":{"nights":3}}',
    );
    expect(savedLocale(storage)).toBeNull();
    saveLocale(storage, 'en');
    expect(savedLocale(storage)).toBe('en');
    expect(storage.json()).toEqual({
      schemaVersion: 5,
      settings: { playerName: 'Léa', locale: 'en' },
      progress: { nights: 3 },
    });
  });

  it('sans sauvegarde (ou abîmée) : une partie neuve, sans prénom', () => {
    for (const initial of [undefined, '{abîmé', '[]', '7']) {
      const storage = memory(initial);
      saveLocale(storage, 'en');
      expect(storage.json()).toEqual({ schemaVersion: SCHEMA_VERSION, settings: { locale: 'en' } });
      const { settings } = migrate(storage.json());
      expect(settings.locale).toBe('en');
      expect(settings.playerName).not.toBe(RECORDED_NAME);
    }
  });

  it('stockage refusé : ni lecture ni écriture ne lèvent d’exception', () => {
    const refused = {
      getItem: (): string | null => {
        throw new Error('refusé');
      },
      setItem: (): void => {
        throw new Error('refusé');
      },
    };
    expect(savedLocale(refused)).toBeNull();
    expect(() => saveLocale(refused, 'en')).not.toThrow();
  });
});
