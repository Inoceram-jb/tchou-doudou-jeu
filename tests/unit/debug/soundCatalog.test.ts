import { describe, expect, it } from 'vitest';
import { AMBIENCE_LAYERS } from '../../../src/audio/ambience';
import { ANIMAL_SYNTHS } from '../../../src/audio/animalSynths';
import { AudioManager } from '../../../src/audio/AudioManager';
import { EDU_SYNTHS } from '../../../src/audio/eduSounds';
import {
  SOUND_CATALOG,
  inventoryMarkdown,
  soundSource,
  type SoundPlay,
} from '../../../src/debug/soundCatalog';
import { LOCO_IDS } from '../../../src/train/catalog';

const plays = <K extends SoundPlay['kind']>(kind: K) =>
  SOUND_CATALOG.map((e) => e.play).filter(
    (p): p is Extract<SoundPlay, { kind: K }> => p.kind === kind,
  );

describe('soundCatalog', () => {
  it('lists every animal call, awakening sound, loco whistle and ambience layer', () => {
    expect(
      plays('animal')
        .map((p) => p.sound)
        .sort(),
    ).toEqual(Object.keys(ANIMAL_SYNTHS).sort());
    expect(
      plays('edu')
        .map((p) => p.name)
        .sort(),
    ).toEqual(Object.keys(EDU_SYNTHS).sort());
    expect(
      plays('ambience')
        .map((p) => p.layer)
        .sort(),
    ).toEqual([...AMBIENCE_LAYERS].sort());
    const whistles = plays('whistle');
    expect(whistles.filter((p) => p.variant === 'normal').map((p) => p.loco)).toEqual([
      ...LOCO_IDS,
    ]);
    expect(whistles.filter((p) => p.variant === 'duck')).toHaveLength(1);
    expect(
      plays('horn')
        .map((p) => p.voice)
        .sort(),
    ).toEqual(['crossing', 'wagon']);
  });

  it('plays every sound method of AudioManager', () => {
    const methods = Object.getOwnPropertyNames(AudioManager.prototype).filter((m) =>
      m.startsWith('play'),
    );
    const used = new Set(SOUND_CATALOG.map((e) => e.method));
    expect(methods.filter((m) => !used.has(m as never))).toEqual([]);
  });

  it('has unique ids and a French label and meaning for each sound', () => {
    const ids = SOUND_CATALOG.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of SOUND_CATALOG) {
      expect(e.label.length, e.id).toBeGreaterThan(0);
      expect(e.meaning.length, e.id).toBeGreaterThan(0);
    }
  });

  it('tells file from synthesis by the files present in public/audio', () => {
    const moo = SOUND_CATALOG.find((e) => e.id === 'moo')!;
    const birds = SOUND_CATALOG.find((e) => e.id === 'birds')!;
    const click = SOUND_CATALOG.find((e) => e.id === 'click')!;
    const files = { sfx: ['moo-2.mp3', 'click.mp3'], ambience: [] };
    expect(soundSource(moo, files)).toBe('fichier');
    expect(soundSource(birds, files)).toBe('synthèse');
    // Gardé en synthèse (inventaire 0.6) : pas de porte « fichier », le fichier serait ignoré.
    expect(click.file).toBeNull();
    expect(soundSource(click, files)).toBe('synthèse');
  });

  it('opens the file door for the whistles, ta-dam, tacs and shutter (0.6 C)', () => {
    const file = (id: string) => SOUND_CATALOG.find((e) => e.id === id)!.file;
    for (const loco of LOCO_IDS) expect(file(`whistle-${loco}`)).toBe(`whistle-${loco}`);
    expect(file('whistle-duck')).toBe('whistle-duck');
    expect(file('taDam')).toBe('rail');
    expect(file('tacs')).toBe('tac');
    expect(file('shutter')).toBe('shutter');
    const synthOnly = SOUND_CATALOG.filter((e) => e.file === null).map((e) => e.id);
    expect(synthOnly.sort()).toEqual(['clack', 'click']);
  });

  it('gives a touched object its own files, the jelly boings without the high ones (0.6 D)', () => {
    const file = (id: string) => SOUND_CATALOG.find((e) => e.id === id)!.file;
    expect(file('touchBoing')).toBe('bounce');
    expect(file('boing')).toBe('boing');
  });

  it('writes the inventory as a Markdown table, verdicts included', () => {
    const md = inventoryMarkdown({ moo: 'garder', shutter: 'refaire' }, { sfx: [], ambience: [] });
    expect(md).toContain('| moo |');
    expect(md).toMatch(/\| moo \|.*\| garder \|/);
    expect(md).toMatch(/\| shutter \|.*\| refaire \|/);
    expect(md.split('\n').filter((l) => l.startsWith('| ')).length).toBe(SOUND_CATALOG.length + 1);
  });
});
