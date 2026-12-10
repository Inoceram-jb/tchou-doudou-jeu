import { describe, expect, it } from 'vitest';
import { AGENT_KINDS } from '../../../src/life/agentKinds';
import { EVENT_TYPES } from '../../../src/life/SpontaneousEvents';
import { LANDMARKS } from '../../../src/models/decor';
import { STICKERS } from '../../../src/stickers/catalog';
import {
  stickerForAgent,
  stickerForEncounter,
  stickersFromProgress,
} from '../../../src/stickers/rules';
import { BIOMES } from '../../../src/world/biomeIds';
import { FEATURES } from '../../../src/world/biomes';
import type { Encounter } from '../../../src/world/encounters';

describe('règles de gain (addendum 0.3 §6)', () => {
  it('un animal ou un ami qui répond au sifflet : son autocollant', () => {
    expect(stickerForAgent('cow')).toBe('cow');
    expect(stickerForAgent('farmer')).toBe('farmer');
  });

  it('ce que le train rencontre : pièce de voie, événement, nuit, averse, arc-en-ciel', () => {
    expect(stickerForEncounter({ kind: 'feature', feature: 'crossing' })).toBe('crossing');
    expect(stickerForEncounter({ kind: 'event', event: 'cowOnTrack' })).toBe('cowOnTrack');
    expect(stickerForEncounter({ kind: 'event', event: 'balloon' })).toBe('balloon');
    expect(stickerForEncounter({ kind: 'night' })).toBe('night');
    expect(stickerForEncounter({ kind: 'weather', weather: 'snow' })).toBe('snow');
    expect(stickerForEncounter({ kind: 'rainbow' })).toBe('rainbow');
  });

  it('un lieu remarquable vu du train (addendum 0.4) : l’oasis, la mare de caramel', () => {
    expect(stickerForEncounter({ kind: 'landmark', landmark: 'oasis' })).toBe('oasis');
    expect(stickerForEncounter({ kind: 'landmark', landmark: 'caramelPond' })).toBe('caramelPond');
  });

  it('tous se gagnent, chacun par une seule règle, J1 seul suffit', () => {
    const encounters: Encounter[] = [
      ...FEATURES.map((feature) => ({ kind: 'feature', feature }) as const),
      ...EVENT_TYPES.map((event) => ({ kind: 'event', event }) as const),
      ...LANDMARKS.map((landmark) => ({ kind: 'landmark', landmark }) as const),
      { kind: 'night' },
      { kind: 'weather', weather: 'rain' },
      { kind: 'weather', weather: 'snow' },
      { kind: 'weather', weather: 'sprinkles' },
      { kind: 'rainbow' },
    ];
    const won = [
      ...AGENT_KINDS.map(stickerForAgent),
      ...encounters.map(stickerForEncounter),
      ...stickersFromProgress({ biomesSeen: [...BIOMES], stations: 1, nights: 0 }),
    ];
    expect(new Set(won).size).toBe(won.length);
    expect([...won].sort()).toEqual([...STICKERS].sort());
  });
});

describe('autocollants mérités par la progression sauvegardée', () => {
  it('rien de vécu : aucun autocollant', () => {
    expect(stickersFromProgress({ biomesSeen: [], stations: 0, nights: 0 })).toEqual([]);
  });

  it('chaque biome vu, la gare dès une gare visitée, la nuit dès une nuit vécue', () => {
    expect(
      stickersFromProgress({ biomesSeen: ['city', 'mountain'], stations: 1, nights: 3 }),
    ).toEqual(['mountain', 'city', 'station', 'night']);
  });

  it('dans l’ordre du catalogue, quel que soit l’ordre des biomes vus', () => {
    const all = stickersFromProgress({
      biomesSeen: ['city', 'forest', 'countryside', 'mountain'],
      stations: 0,
      nights: 0,
    });
    expect(all).toEqual(['countryside', 'forest', 'mountain', 'city']);
  });
});
