import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceOutput } from '../../../src/audio/AudioManager';
import { CLIP_VOICE_LEVEL } from '../../../src/audio/music';
import { ClipVoice } from '../../../src/voice/ClipVoice';
import type { LineKey } from '../../../src/voice/voiceLines';

/** Source de tampon factice : comme dans un navigateur, `stop()` déclenche aussi `onended`. */
class FakeSource {
  buffer: { duration: number } | null = null;
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  connect<T>(node: T): T {
    return node;
  }
  start(): void {
    this.started = true;
  }
  stop(): void {
    this.stopped = true;
    this.onended?.();
  }
  /** Le clip arrive au bout. */
  end(): void {
    this.onended?.();
  }
}

function fakeAudio(duration = 1) {
  const sources: FakeSource[] = [];
  const gains: { gain: { value: number } }[] = [];
  const ctx = {
    decodeAudioData: vi.fn(async () => ({ duration })),
    createBufferSource: () => {
      const s = new FakeSource();
      sources.push(s);
      return s;
    },
    createGain: () => {
      const g = { gain: { value: 1 }, connect: <T>(n: T): T => n, disconnect: () => undefined };
      gains.push(g);
      return g;
    },
  };
  const output = { ctx, out: {} } as unknown as VoiceOutput;
  return { output, sources, gains, ctx };
}

const say = (key: string): { key: LineKey; text: string } => ({ key: key as LineKey, text: key });
/** Laisse passer le chargement et le décodage (promesses). */
const settle = () => vi.advanceTimersByTimeAsync(0);

let audio: ReturnType<typeof fakeAudio>;
let running: boolean;
let load: ReturnType<typeof vi.fn<(url: string) => Promise<ArrayBuffer>>>;
let voice: ClipVoice;

beforeEach(() => {
  vi.useFakeTimers();
  audio = fakeAudio();
  running = true;
  load = vi.fn(async () => new ArrayBuffer(8));
  voice = new ClipVoice(() => (running ? audio.output : null), {
    list: ['hello.mp3', 'bye.mp3', 'moon.mp3'],
    load,
    maxClips: 2,
  });
});
afterEach(() => vi.useRealTimers());

describe('ClipVoice : les clips passent par le contexte audio (iOS, après 0.8 D)', () => {
  it('disponible seulement quand le contexte tourne', () => {
    expect(voice.available).toBe(true);
    running = false;
    expect(voice.available).toBe(false);
  });

  it('charge, décode, joue au niveau des clips, et prévient à la fin', async () => {
    const onEnd = vi.fn();
    voice.volume = 0.5;
    voice.speak(say('hello'), onEnd);
    await settle();
    expect(load).toHaveBeenCalledWith(expect.stringMatching(/audio\/voice\/hello\.mp3$/));
    const [source] = audio.sources;
    expect(source?.started).toBe(true);
    expect(audio.gains[0]?.gain.value).toBeCloseTo(CLIP_VOICE_LEVEL * 0.5);
    expect(onEnd).not.toHaveBeenCalled();
    source?.end();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('un clip déjà décodé ne se recharge pas', async () => {
    voice.speak(say('hello'), () => undefined);
    await settle();
    audio.sources[0]?.end();
    voice.speak(say('hello'), () => undefined);
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(audio.sources).toHaveLength(2);
  });

  it('mémoire bornée : le clip le plus ancien est oublié', async () => {
    for (const key of ['hello', 'bye', 'moon', 'hello']) {
      voice.speak(say(key), () => undefined);
      await settle();
    }
    expect(load).toHaveBeenCalledTimes(4);
  });

  it('coupé pendant le chargement : ne joue pas, ne rappelle pas sa fin', async () => {
    const onEnd = vi.fn();
    voice.speak(say('hello'), onEnd);
    voice.cancel();
    await settle();
    expect(audio.sources).toHaveLength(0);
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('coupé pendant la lecture : la source s’arrête, sans rappeler sa fin', async () => {
    const onEnd = vi.fn();
    voice.speak(say('hello'), onEnd);
    await settle();
    voice.cancel();
    expect(audio.sources[0]?.stopped).toBe(true);
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('un clip illisible passe son tour, et sera redemandé', async () => {
    load.mockRejectedValueOnce(new Error('réseau'));
    const onEnd = vi.fn();
    voice.speak(say('hello'), onEnd);
    await settle();
    expect(onEnd).toHaveBeenCalledTimes(1);
    voice.speak(say('hello'), () => undefined);
    await settle();
    expect(audio.sources).toHaveLength(1);
  });

  it('jamais bloqué : un chargement qui traîne, une lecture qui ne finit pas (contexte coupé)', async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    const stuck = vi.fn();
    voice.speak(say('hello'), stuck);
    await vi.advanceTimersByTimeAsync(3000);
    expect(stuck).toHaveBeenCalledTimes(1);

    const silent = vi.fn();
    voice.speak(say('bye'), silent);
    await settle();
    await vi.advanceTimersByTimeAsync(1400);
    expect(silent).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(silent).toHaveBeenCalledTimes(1);
  });

  it('contexte arrêté ou clip absent : fin tout de suite', () => {
    const onEnd = vi.fn();
    voice.speak(say('absent'), onEnd);
    running = false;
    voice.speak(say('hello'), onEnd);
    expect(onEnd).toHaveBeenCalledTimes(2);
    expect(load).not.toHaveBeenCalled();
  });
});
