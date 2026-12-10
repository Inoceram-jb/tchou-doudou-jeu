import { describe, expect, it } from 'vitest';
import { blindOrder, groupTrial, repeatFilter } from '../../../scripts/lib/sfxTrial.ts';

const entry = (
  name: string,
  model: string,
  file: string,
  date = '2026-11-30T10:00:00Z',
  voice?: string,
) => ({ name, model, file, date, ...(voice ? { voice } : {}) });
const files = (s: { models: readonly { files: readonly { file: string }[] }[] }) =>
  s.models.map((m) => m.files.map((f) => f.file));

describe('sfxTrial', () => {
  it('groups candidates by sound (prompt order) then by model (catalog order)', () => {
    const sounds = groupTrial(
      [
        entry('gulls', 'sonilo/v1.1/text-to-sound-effects', 'g-s1'),
        entry('moo', 'fal-ai/elevenlabs/sound-effects/v2', 'm-2'),
        entry('moo', 'elevenlabs/sound-effects/v3', 'm-3a'),
        entry('moo', 'elevenlabs/sound-effects/v3', 'm-3b'),
        entry('bark', 'elevenlabs/sound-effects/v3', 'ignored: no prompt'),
      ],
      [{ name: 'moo' }, { name: 'gulls' }],
    );
    expect(sounds.map((s) => s.name)).toEqual(['moo', 'gulls']);
    expect(sounds[0]!.models.map((m) => m.model.slug)).toEqual(['el3', 'el2']);
    expect(files(sounds[0]!)).toEqual([['m-3a', 'm-3b'], ['m-2']]);
    expect(sounds[1]!.models.map((m) => m.model.slug)).toEqual(['sonilo']);
  });

  it('orders the candidates of a model by voice, in prompt order, and keeps the voice', () => {
    const v3 = 'elevenlabs/sound-effects/v3';
    const sounds = groupTrial(
      [
        entry('moo', v3, 'm-aigu-1', undefined, 'aigu'),
        entry('moo', v3, 'm-grave-1', undefined, 'grave'),
        entry('moo', v3, 'm-aigu-2', undefined, 'aigu'),
      ],
      [
        { name: 'moo', voice: 'grave' },
        { name: 'moo', voice: 'aigu' },
      ],
    );
    expect(sounds).toHaveLength(1);
    expect(sounds[0]!.models[0]!.files.map((f) => [f.file, f.voice])).toEqual([
      ['m-grave-1', 'grave'],
      ['m-aigu-1', 'aigu'],
      ['m-aigu-2', 'aigu'],
    ]);
  });

  it('repeats a clip as the game does: copies delayed by the interval, overlapping, not cut', () => {
    expect(repeatFilter(0.45, 3)).toBe(
      'asplit=3[r0][r1][r2];[r1]adelay=450:all=1[d1];[r2]adelay=900:all=1[d2];' +
        '[r0][d1][d2]amix=inputs=3:normalize=0:duration=longest',
    );
  });

  it('drops candidates generated before --since', () => {
    const sounds = groupTrial(
      [entry('moo', 'elevenlabs/sound-effects/v3', 'old', '2026-11-30T08:34:47Z')],
      [{ name: 'moo' }],
      '2026-11-30T09:00:00Z',
    );
    expect(sounds).toEqual([]);
  });

  it('shuffles the models per sound, the same way every time', () => {
    const slugs = ['el3', 'el2', 'mirelo', 'sonilo'];
    const moo = blindOrder('moo', slugs);
    expect([...moo].sort()).toEqual([...slugs].sort());
    expect(blindOrder('moo', slugs)).toEqual(moo);
    const orders = ['moo', 'whistle-steam', 'whistle-star', 'shutter', 'gulls'].map((n) =>
      blindOrder(n, slugs).join(),
    );
    expect(new Set(orders).size).toBeGreaterThan(1);
  });
});
