import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GAME_PARAM_KEYS, startsGameDirectly } from '../../../src/site/launch';

describe('Addendum 0.5 §3.2 : le jeu démarre directement, sans la page d’accueil', () => {
  it('sans paramètre, la page d’accueil s’affiche', () => {
    expect(startsGameDirectly('')).toBe(false);
    expect(startsGameDirectly('?')).toBe(false);
  });

  it('?jouer démarre le jeu (application installée)', () => {
    expect(startsGameDirectly('?jouer')).toBe(true);
    expect(startsGameDirectly('?jouer=1')).toBe(true);
  });

  it('un paramètre du jeu démarre le jeu (e2e, captures)', () => {
    expect(startsGameDirectly('?debug&seed=7')).toBe(true);
    expect(startsGameDirectly('?scene=padprobe')).toBe(true);
    expect(startsGameDirectly('?utm_source=x&nodepot')).toBe(true);
  });

  it('un paramètre inconnu affiche la page', () => {
    expect(startsGameDirectly('?utm_source=messagerie')).toBe(false);
  });

  it('la liste couvre tous les paramètres lus par parseDebugParams', () => {
    const source = readFileSync('src/debug/params.ts', 'utf8');
    const read = new Set([...source.matchAll(/\.(?:get|has)\('([a-z]+)'\)/g)].map((m) => m[1]));
    expect(read.size).toBeGreaterThan(20);
    expect([...read].filter((k) => !GAME_PARAM_KEYS.includes(k!))).toEqual([]);
  });
});
