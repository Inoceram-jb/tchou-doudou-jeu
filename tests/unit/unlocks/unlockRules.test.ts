import { describe, expect, it } from 'vitest';
import {
  candyLandEarned,
  newlyEarned,
  parseSurprises,
  SURPRISES,
  type ProgressSnapshot,
} from '../../../src/unlocks/UnlockRules';
import type { BiomeId } from '../../../src/world/biomeIds';
import { BASE_BIOMES } from '../../../src/world/biomes';

const none: ProgressSnapshot = {
  firstGoal: false,
  alphabetComplete: false,
  stations: 0,
  nights: 0,
  whistles: 0,
  biomesSeen: ['countryside'],
};

describe('UnlockRules — conditions du GDD §12', () => {
  it('rien au départ', () => {
    expect(newlyEarned(none, new Set())).toEqual([]);
  });

  it.each([
    [{ firstGoal: true }, 'starLoco'],
    [{ stations: 10 }, 'rainbowWagon'],
    [{ nights: 1 }, 'cityFireworks'],
    [{ whistles: 50 }, 'duckWhistle'],
    [{ biomesSeen: ['city', 'mountain', 'countryside', 'forest'] }, 'hats'],
    [{ alphabetComplete: true }, 'rainbowTrack'],
  ] as const)('%o → %s', (progress, surprise) => {
    expect(newlyEarned({ ...none, ...progress }, new Set())).toEqual([surprise]);
  });

  it('juste sous le seuil : pas encore', () => {
    const three: readonly BiomeId[] = ['countryside', 'forest', 'city'];
    expect(
      newlyEarned({ ...none, stations: 9, whistles: 49, biomesSeen: three }, new Set()),
    ).toEqual([]);
  });

  it('chapeaux : les 4 biomes de base vus (GDD §12), dans n’importe quel ordre', () => {
    expect(newlyEarned({ ...none, biomesSeen: [...BASE_BIOMES].reverse() }, new Set())).toEqual([
      'hats',
    ]);
  });

  it('Bonbons (addendum 0.4) : la mer et le désert vus, dans n’importe quel ordre', () => {
    expect(candyLandEarned(['desert', 'countryside'])).toBe(false);
    expect(candyLandEarned(['sea', 'city', 'desert'])).toBe(true);
    expect(newlyEarned({ ...none, biomesSeen: ['sea', 'countryside'] }, new Set())).toEqual([]);
    expect(newlyEarned({ ...none, biomesSeen: ['desert', 'sea'] }, new Set())).toEqual([
      'candyLand',
    ]);
  });

  it('`?unlock=candyLand` et `?unlock=all` la débloquent', () => {
    expect(parseSurprises('candyLand')).toEqual(['candyLand']);
    expect(parseSurprises('all')).toContain('candyLand');
  });

  it('une surprise déjà débloquée ne revient pas (cumul entre sessions)', () => {
    const all = { ...none, firstGoal: true, stations: 12, nights: 2 };
    expect(newlyEarned(all, new Set(['starLoco']))).toEqual(['rainbowWagon', 'cityFireworks']);
  });
});

describe('parseSurprises — `?unlock=` (raccourci debug)', () => {
  it('all = toutes, dans l’ordre du GDD', () => {
    expect(parseSurprises('all')).toEqual([...SURPRISES]);
  });

  it('une liste (rangée dans l’ordre du GDD), les inconnues ignorées', () => {
    expect(parseSurprises('hats,nope,duckWhistle')).toEqual(['duckWhistle', 'hats']);
    expect(parseSurprises('')).toEqual([]);
  });
});
