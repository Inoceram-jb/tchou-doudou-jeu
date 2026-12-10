import { describe, expect, it } from 'vitest';
import {
  candidatePath,
  estimateCost,
  findModel,
  parsePrompts,
  selectPrompts,
  type SfxPrompt,
} from '../../../scripts/lib/falSfx.ts';

const moo: SfxPrompt = {
  name: 'moo',
  text: 'A soft friendly cartoon cow moo',
  fr: 'Un meuh doux de vache de dessin animé',
  duration: 2,
  loop: false,
  variants: 4,
};
const birds: SfxPrompt = { ...moo, name: 'birds', duration: 30, loop: true, variants: 3 };
const calf: SfxPrompt = { ...moo, voice: 'aigu', text: 'A high little calf moo' };
const el3 = findModel('el3');
const el2 = findModel('el2');
const mirelo = findModel('mirelo');
const sonilo = findModel('sonilo');

describe('falSfx', () => {
  it('builds the ElevenLabs request body from a prompt', () => {
    expect(el3.body(moo)).toEqual({
      text: 'A soft friendly cartoon cow moo',
      duration_seconds: 2,
      loop: false,
      prompt_influence: 0.3,
      output_format: 'mp3_44100_128',
    });
    expect(el2.body(birds)).toMatchObject({ loop: true });
  });

  it('omits the duration when the prompt leaves it to the model', () => {
    expect(el3.body({ ...moo, duration: null })).not.toHaveProperty('duration_seconds');
  });

  it('caps the duration at what the model accepts (V2 : 22 s)', () => {
    expect(el3.body(birds)).toMatchObject({ duration_seconds: 30 });
    expect(el2.body(birds)).toMatchObject({ duration_seconds: 22 });
  });

  it('builds the Mirelo body: one MP3 sample, sounds to avoid as negative prompt', () => {
    expect(mirelo.body({ ...moo, avoid: 'music, voices' })).toEqual({
      prompt: 'A soft friendly cartoon cow moo',
      duration: 2,
      num_samples: 1,
      upload_audio_format: 'mp3',
      negative_prompt: 'music, voices',
    });
    expect(mirelo.body(moo)).not.toHaveProperty('negative_prompt');
  });

  it('builds the Sonilo body in MP3', () => {
    expect(sonilo.body(moo)).toEqual({
      prompt: 'A soft friendly cartoon cow moo',
      duration: 2,
      audio_format: 'mp3',
    });
  });

  it('only ElevenLabs models loop seamlessly', () => {
    expect([el3, el2, mirelo, sonilo].map((m) => m.loops)).toEqual([true, true, false, false]);
    expect(mirelo.body(birds)).not.toHaveProperty('loop');
  });

  it('reads the audio URL and the seed from each response shape', () => {
    const one = { audio: { url: 'https://x/a.mp3' } };
    expect(el3.audioUrl(one)).toBe('https://x/a.mp3');
    expect(sonilo.audioUrl(one)).toBe('https://x/a.mp3');
    const many = { audio: [{ url: 'https://x/m.mp3' }], seeds: [42] };
    expect(mirelo.audioUrl(many)).toBe('https://x/m.mp3');
    expect(mirelo.seed(many)).toBe(42);
    expect(el3.seed(one)).toBeNull();
    expect(el3.audioUrl({})).toBeNull();
  });

  it('finds a model by slug or endpoint, and rejects an unknown one', () => {
    expect(findModel('elevenlabs/sound-effects/v3')).toBe(el3);
    expect(() => findModel('cassette')).toThrow(/el3, el2, mirelo, sonilo/);
  });

  it('estimates the cost per generated second, variants included', () => {
    expect(estimateCost(el3, [moo, birds])).toBeCloseTo((2 * 4 + 30 * 3) * 0.002);
    expect(estimateCost(el3, [moo], 1)).toBeCloseTo(2 * 0.002);
    expect(estimateCost(sonilo, [moo], 1)).toBeCloseTo(2 * 0.0018);
    expect(estimateCost(mirelo, [moo], 1)).toBeCloseTo(2 * 0.01);
  });

  it('counts a prompt without duration as the 30 s maximum', () => {
    expect(estimateCost(el3, [{ ...moo, duration: null, variants: 1 }])).toBeCloseTo(30 * 0.002);
  });

  it('names candidates <name>/<name>[-<voice>]-<model>-<n>.mp3', () => {
    expect(candidatePath('docs/audio/candidats', moo, el3, 3)).toBe(
      'docs/audio/candidats/moo/moo-el3-3.mp3',
    );
    expect(candidatePath('docs/audio/candidats', calf, el3, 1)).toBe(
      'docs/audio/candidats/moo/moo-aigu-el3-1.mp3',
    );
  });

  it('selects prompts by name, every voice of a sound, and rejects unknown names', () => {
    expect(selectPrompts([moo, birds], ['birds'])).toEqual([birds]);
    expect(selectPrompts([moo, birds], [])).toEqual([moo, birds]);
    expect(selectPrompts([moo, birds, calf], ['moo'])).toEqual([moo, calf]);
    expect(() => selectPrompts([moo, birds], ['bark'])).toThrow(/bark/);
  });

  it('skips sounds by name', () => {
    expect(selectPrompts([moo, birds, calf], [], ['moo'])).toEqual([birds]);
    expect(() => selectPrompts([moo, birds], [], ['bark'])).toThrow(/bark/);
  });

  it('rejects two prompts for the same sound and voice', () => {
    expect(parsePrompts(JSON.stringify({ sounds: [moo, calf] }))).toEqual([moo, calf]);
    expect(() => parsePrompts(JSON.stringify({ sounds: [calf, calf] }))).toThrow(/moo-aigu/);
  });

  it('parses and validates the prompt file', () => {
    const json = JSON.stringify({ sounds: [moo] });
    expect(parsePrompts(json)).toEqual([moo]);
    const tooLong = JSON.stringify({ sounds: [{ ...moo, text: 'x'.repeat(451) }] });
    expect(() => parsePrompts(tooLong)).toThrow(/450/);
    const badDuration = JSON.stringify({ sounds: [{ ...moo, duration: 31 }] });
    expect(() => parsePrompts(badDuration)).toThrow(/0,5 à 30/);
  });
});
