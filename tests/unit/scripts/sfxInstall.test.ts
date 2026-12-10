import { describe, expect, it } from 'vitest';
import type { SfxPrompt } from '../../../scripts/lib/falSfx.ts';
import {
  filterChain,
  installPlan,
  parseChoices,
  parseMaxVolume,
  staleFiles,
} from '../../../scripts/lib/sfxInstall.ts';

const prompt = (name: string, loop = false): SfxPrompt => ({
  name,
  text: 't',
  fr: 'f',
  duration: loop ? 30 : 1,
  loop,
  variants: 1,
});
const prompts = [prompt('moo'), prompt('rail'), prompt('bells', true)];

describe('sfxInstall', () => {
  it('installs the chosen candidates as variants played in turn', () => {
    const plan = installPlan(
      parseChoices(JSON.stringify({ moo: { files: ['moo-grave-el3-1', 'moo-aigu-el3-2'] } })),
      prompts,
      'cand',
      'public/audio',
    );
    expect(plan.map((s) => [s.from, s.to])).toEqual([
      ['cand/moo/moo-grave-el3-1.mp3', 'public/audio/sfx/moo.mp3'],
      ['cand/moo/moo-aigu-el3-2.mp3', 'public/audio/sfx/moo-2.mp3'],
    ]);
  });

  it("installs a sound from another one's candidates (`from`), under its own name", () => {
    const plan = installPlan(
      parseChoices(JSON.stringify({ bounce: { from: 'moo', files: ['moo-grave-el3-1'] } })),
      prompts,
      'cand',
      'public/audio',
    );
    expect(plan.map((s) => [s.name, s.from, s.to])).toEqual([
      ['bounce', 'cand/moo/moo-grave-el3-1.mp3', 'public/audio/sfx/bounce.mp3'],
    ]);
  });

  it('puts loops in ambience at −12 dBFS, the rest in sfx at −8 dBFS, unless the choice says', () => {
    const plan = installPlan(
      parseChoices(
        JSON.stringify({
          bells: { files: ['bells-el3-1'] },
          moo: { files: ['moo-el3-1'] },
          rail: { files: ['rail-el3-1'], peak: -14 },
        }),
      ),
      prompts,
      'cand',
      'public/audio',
    );
    expect(plan.map((s) => [s.to, s.loop, s.peak])).toEqual([
      ['public/audio/ambience/bells.mp3', true, -12],
      ['public/audio/sfx/moo.mp3', false, -8],
      ['public/audio/sfx/rail.mp3', false, -14],
    ]);
  });

  it('rejects a sound without prompt, an empty choice and a peak above 0 dBFS', () => {
    const plan = (o: object) =>
      installPlan(parseChoices(JSON.stringify(o)), prompts, 'cand', 'public/audio');
    expect(() => plan({ bark: { files: ['x'] } })).toThrow(/bark/);
    expect(() => plan({ moo: { files: [] } })).toThrow(/moo/);
    expect(() => plan({ moo: { files: ['m'], peak: 1 } })).toThrow(/moo/);
  });

  it('trims the silence of a one-shot sound, never of a loop (its seam)', () => {
    expect(filterChain(false, -4.5)).toMatch(/^silenceremove=.*areverse.*volume=-4\.50dB$/);
    expect(filterChain(true, 2)).toBe('volume=2.00dB');
  });

  it('finds the files of a sound already installed, variants included, and only them', () => {
    expect(staleFiles(['moo.mp3', 'moo-2.mp3', 'moose.mp3', 'baa.mp3', '.gitkeep'], 'moo')).toEqual(
      ['moo.mp3', 'moo-2.mp3'],
    );
  });

  it('reads the peak measured by volumedetect', () => {
    expect(parseMaxVolume('[Parsed_volumedetect_0 @ 0x1] max_volume: -7.3 dB\n')).toBe(-7.3);
    expect(() => parseMaxVolume('nothing')).toThrow(/max_volume/);
  });
});
