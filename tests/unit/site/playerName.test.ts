import { describe, expect, it } from 'vitest';
import { cleanPlayerName, savedPlayerName } from '../../../src/site/playerName';
import {
  DEFAULT_PLAYER_NAME,
  MAX_NAME_LENGTH,
  RECORDED_NAME,
  SAVE_KEY,
  defaultSave,
} from '../../../src/save/schema';

function storageWith(raw: string | null): { getItem(key: string): string | null } {
  return { getItem: (key) => (key === SAVE_KEY ? raw : null) };
}

function saveNamed(name: string): string {
  const data = defaultSave();
  data.settings.playerName = name;
  return JSON.stringify(data);
}

describe('Addendum 0.5 A2 : le prénom saisi sur la page', () => {
  it('vide ou fait d’espaces : rien ne change', () => {
    expect(cleanPlayerName('')).toBeNull();
    expect(cleanPlayerName('   ')).toBeNull();
  });

  it('espaces retirés, longueur du menu parent', () => {
    expect(cleanPlayerName('  Léa ')).toBe('Léa');
    expect(cleanPlayerName('x'.repeat(40))).toHaveLength(MAX_NAME_LENGTH);
  });
});

describe('Addendum 0.5 A2 : le champ est pré-rempli avec le prénom enregistré', () => {
  it('le prénom enregistré', () => {
    expect(savedPlayerName(storageWith(saveNamed('Léa')))).toBe('Léa');
  });

  it('jamais le prénom par défaut (vie privée, 0.5 §1), ni l’ancien défaut d’avant la 0.9', () => {
    expect(savedPlayerName(storageWith(saveNamed(DEFAULT_PLAYER_NAME)))).toBe('');
    expect(savedPlayerName(storageWith(saveNamed(RECORDED_NAME)))).toBe('');
  });

  it('sans sauvegarde, illisible ou inaccessible : vide, sans erreur', () => {
    expect(savedPlayerName(storageWith(null))).toBe('');
    expect(savedPlayerName(storageWith('{pas du json'))).toBe('');
    expect(savedPlayerName(storageWith('{"settings":{"playerName":3}}'))).toBe('');
    const throwing = {
      getItem: (): string | null => {
        throw new Error('bloqué');
      },
    };
    expect(savedPlayerName(throwing)).toBe('');
  });
});
