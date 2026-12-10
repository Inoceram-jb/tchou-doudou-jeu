import { describe, expect, it } from 'vitest';
import {
  HEARD_SECONDS,
  JUKEBOX_TRACKS,
  MusicListening,
  gridEntry,
  gridMove,
  heardFromProgress,
} from '../../../src/audio/jukebox';

describe('jukebox', () => {
  it('lists every biome by day then night, then the depot and the lullaby', () => {
    expect(JUKEBOX_TRACKS.map((t) => t.key)).toEqual([
      'countryside_day',
      'countryside_night',
      'forest_day',
      'forest_night',
      'mountain_day',
      'mountain_night',
      'city_day',
      'city_night',
      'desert_day',
      'desert_night',
      'sea_day',
      'sea_night',
      'candy_day',
      'candy_night',
      'depot',
      'lullaby',
    ]);
    expect(JUKEBOX_TRACKS[1]).toMatchObject({ picture: 'countryside', time: 'night' });
  });

  it('hears a track once it has played 30 s in all, once', () => {
    const listening = new MusicListening(['depot']);
    expect(listening.update(HEARD_SECONDS, 'depot')).toBeNull();
    expect(listening.update(20, 'forest_day')).toBeNull();
    expect(listening.update(20, null)).toBeNull();
    expect(listening.update(5, 'city_day')).toBeNull();
    expect(listening.update(10, 'forest_day')).toBe('forest_day');
    expect(listening.update(60, 'forest_day')).toBeNull();
    expect(listening.heard.has('forest_day')).toBe(true);
  });

  it('moves in a 4-column grid; left and right edges lead out, top and bottom stay', () => {
    expect(gridMove(5, 'left')).toBe(4);
    expect(gridMove(5, 'right')).toBe(6);
    expect(gridMove(5, 'up')).toBe(1);
    expect(gridMove(5, 'down')).toBe(9);
    expect(gridMove(4, 'left')).toBe('out');
    expect(gridMove(7, 'right')).toBe('out');
    expect(gridMove(2, 'up')).toBe(2);
    expect(gridMove(14, 'down')).toBe(14);
    expect(gridEntry(9, 'left')).toBe(8);
    expect(gridEntry(9, 'right')).toBe(11);
  });

  it('gives an old save the day tracks of the biomes seen, their nights after one, and the depot', () => {
    expect(heardFromProgress({ biomesSeen: ['countryside', 'sea'], nights: 0 })).toEqual([
      'countryside_day',
      'sea_day',
      'depot',
    ]);
    expect(heardFromProgress({ biomesSeen: ['forest'], nights: 2 })).toEqual([
      'forest_day',
      'forest_night',
      'depot',
    ]);
    expect(heardFromProgress({ biomesSeen: [], nights: 0 })).toEqual([]);
  });
});
