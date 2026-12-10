import { describe, expect, it } from 'vitest';
import { requestPersistence } from '../../../src/save/persistence';

const storage = (persisted: boolean, granted: boolean | Error) => ({
  persisted: () => Promise.resolve(persisted),
  persist: () => (granted instanceof Error ? Promise.reject(granted) : Promise.resolve(granted)),
});

describe('requestPersistence (addendum 0.8 §1) : ne pas effacer la sauvegarde', () => {
  it('déjà protégée, ou accordée : protégée', async () => {
    expect(await requestPersistence(storage(true, false))).toBe('persisted');
    expect(await requestPersistence(storage(false, true))).toBe('persisted');
  });

  it('refusée, ou en erreur : refusée (le parent sera prévenu)', async () => {
    expect(await requestPersistence(storage(false, false))).toBe('denied');
    expect(await requestPersistence(storage(false, new Error('non')))).toBe('denied');
  });

  it('navigateur sans stockage protégé : inconnu de lui', async () => {
    expect(await requestPersistence(undefined)).toBe('unsupported');
  });
});
