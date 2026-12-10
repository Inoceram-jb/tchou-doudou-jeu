import { describe, expect, it } from 'vitest';
import {
  biomeTrack,
  CLIP_VOICE_LEVEL,
  clipVolume,
  DUCK_LEVEL,
  MUSIC_LEVEL,
  MUSIC_SETTLE,
  MusicDirector,
  mixLevels,
  musicKey,
  type BiomeMusic,
  type MusicWish,
} from '../../../src/audio/music';

const ALL = new Set([
  'countryside_day',
  'countryside_night',
  'forest_day',
  'forest_night',
  'mountain_day',
  'mountain_night',
  'city_day',
  'city_night',
  'depot',
  'lullaby',
]);

const world = (biome: MusicWish['biome'], night = false): MusicWish => ({
  scene: 'world',
  biome,
  night,
});

describe('musicKey — une piste par biome et par heure (GDD §17.1)', () => {
  it('le biome et sa variante de nuit', () => {
    expect(musicKey(world('countryside'))).toBe('countryside_day');
    expect(musicKey(world('city', true))).toBe('city_night');
  });

  it('le dépôt et la berceuse de fin de session', () => {
    expect(musicKey({ scene: 'depot', biome: 'forest', night: true })).toBe('depot');
    expect(musicKey({ scene: 'sleep', biome: 'forest', night: false })).toBe('lullaby');
  });
});

describe('biomeTrack — piste de repli (addendum 0.4 : une piste empruntée en attendant)', () => {
  const desert: BiomeMusic = {
    day: 'desert_day',
    night: 'desert_night',
    fallback: { day: 'countryside_day', night: 'mountain_night' },
  };

  it('tant que ses fichiers manquent, le biome emprunte sa piste de repli', () => {
    expect(biomeTrack(desert, false, ALL)).toBe('countryside_day');
    expect(biomeTrack(desert, true, ALL)).toBe('mountain_night');
  });

  it('le fichier du biome, une fois déposé, prend la place du repli (sans code)', () => {
    const dropped = new Set([...ALL, 'desert_day']);
    expect(biomeTrack(desert, false, dropped)).toBe('desert_day');
    expect(biomeTrack(desert, true, dropped)).toBe('mountain_night');
  });

  it('ni piste ni repli : silence', () => {
    expect(biomeTrack(desert, false, new Set())).toBeNull();
    expect(biomeTrack({ day: 'forest_day', night: 'forest_night' }, false, new Set())).toBeNull();
  });
});

describe('MusicDirector', () => {
  it('commence tout de suite avec la piste voulue', () => {
    const d = new MusicDirector(ALL);
    expect(d.update(0.016, world('forest'))).toBe('forest_day');
  });

  it('silence si la piste manque (aucun fichier demandé)', () => {
    const d = new MusicDirector(new Set(['depot']));
    expect(d.update(0.016, world('forest'))).toBeNull();
    expect(d.update(0.016, { scene: 'depot', biome: 'forest', night: false })).toBe('depot');
  });

  it('changement de biome ou d’heure : attend qu’il se confirme (pas de va-et-vient)', () => {
    const d = new MusicDirector(ALL);
    d.update(0.1, world('countryside'));
    // La frontière est franchie puis refranchie aussitôt : la musique ne bouge pas.
    for (let t = 0; t < MUSIC_SETTLE - 0.5; t += 0.1) d.update(0.1, world('forest'));
    expect(d.update(0.1, world('countryside'))).toBe('countryside_day');
    // Le biome change pour de bon.
    let track: string | null = null;
    for (let t = 0; t < MUSIC_SETTLE + 0.2; t += 0.1) track = d.update(0.1, world('forest'));
    expect(track).toBe('forest_day');
    for (let t = 0; t < MUSIC_SETTLE + 0.2; t += 0.1) track = d.update(0.1, world('forest', true));
    expect(track).toBe('forest_night');
  });

  it('juke-box : la piste choisie tout de suite, puis la musique du dépôt dès qu’il se tait', () => {
    const d = new MusicDirector(ALL);
    const depot = { scene: 'depot', biome: 'city', night: false } as const;
    expect(d.update(0.1, depot)).toBe('depot');
    expect(d.update(0.1, { ...depot, jukebox: 'forest_night' })).toBe('forest_night');
    expect(d.update(0.1, { ...depot, jukebox: 'city_day' })).toBe('city_day');
    expect(d.update(0.1, { ...depot, jukebox: null })).toBe('depot');
    expect(d.update(0.1, { ...depot, jukebox: 'absent' })).toBe('depot');
  });

  it('dépôt et fin de session : tout de suite', () => {
    const d = new MusicDirector(ALL);
    d.update(0.1, world('city'));
    expect(d.update(0.1, { scene: 'depot', biome: 'city', night: false })).toBe('depot');
    expect(d.update(0.1, world('city'))).toBe('city_day');
    expect(d.update(0.1, { scene: 'sleep', biome: 'city', night: false })).toBe('lullaby');
  });
});

describe('mixLevels — volumes du menu parent et voix par-dessus la musique', () => {
  const v = { master: 0.8, music: 0.5, sfx: 1, voice: 1 };

  it('chaque bus suit son curseur', () => {
    const m = mixLevels(v, false);
    expect(m.master).toBeCloseTo(0.8);
    expect(m.music).toBeCloseTo(MUSIC_LEVEL * 0.5);
    expect(m.voice).toBeCloseTo(0.8);
    expect(mixLevels({ ...v, sfx: 0 }, false).sfx).toBe(0);
    expect(mixLevels({ ...v, sfx: 0 }, false).ambience).toBe(0);
  });

  it('la musique baisse quand la voix parle', () => {
    expect(mixLevels(v, true).music).toBeCloseTo(MUSIC_LEVEL * 0.5 * DUCK_LEVEL);
    expect(DUCK_LEVEL).toBeLessThan(0.5);
  });

  it('l’ambiance (pluie comprise) baisse aussi sous la voix, moins que la musique', () => {
    const quiet = mixLevels(v, true).ambience / mixLevels(v, false).ambience;
    expect(quiet).toBeLessThan(0.75);
    expect(quiet).toBeGreaterThan(DUCK_LEVEL);
  });

  it('les clips enregistrés (−16 LUFS) plus bas que la synthèse, même curseur', () => {
    expect(CLIP_VOICE_LEVEL).toBeGreaterThan(0);
    expect(CLIP_VOICE_LEVEL).toBeLessThan(1);
    expect(clipVolume(mixLevels(v, false).voice)).toBeCloseTo(0.8 * CLIP_VOICE_LEVEL);
    expect(clipVolume(2)).toBe(CLIP_VOICE_LEVEL);
    expect(clipVolume(-1)).toBe(0);
  });

  it('valeurs hors bornes ramenées entre 0 et 1', () => {
    const m = mixLevels({ master: 2, music: -1, sfx: 0.5, voice: 3 }, false);
    expect(m.master).toBe(1);
    expect(m.music).toBe(0);
    expect(m.voice).toBe(1);
  });
});
