// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceOutput } from '../../../src/audio/AudioManager';
import { ClipVoice } from '../../../src/voice/ClipVoice';
import { GameVoice } from '../../../src/voice/GameVoice';
import { pickVoice } from '../../../src/voice/TtsVoice';

const voiceOf = (lang: string, localService = true): SpeechSynthesisVoice =>
  ({ lang, localService, name: `${lang} ${localService}` }) as SpeechSynthesisVoice;

describe('TtsVoice : la voix de la langue (addendum 1.0 C)', () => {
  const fr = voiceOf('fr-FR');
  const us = voiceOf('en-US');
  const gb = voiceOf('en-GB');

  it('en-US d’abord, puis toute voix anglaise ; jamais une voix d’une autre langue', () => {
    expect(pickVoice([fr, gb, us], 'en')).toBe(us);
    expect(pickVoice([fr, gb], 'en')).toBe(gb);
    expect(pickVoice([fr], 'en')).toBeNull();
    expect(pickVoice([us, fr], 'fr')).toBe(fr);
    expect(pickVoice([us], 'fr')).toBeNull();
  });

  it('une voix locale (hors ligne) avant une voix en ligne', () => {
    const online = voiceOf('en-US', false);
    expect(pickVoice([online, gb], 'en')).toBe(gb);
    expect(pickVoice([fr, online], 'en')).toBe(online);
  });

  it('« en_US » (Android) vaut « en-US »', () => {
    const android = voiceOf('en_US');
    expect(pickVoice([gb, android], 'en')).toBe(android);
  });
});

describe('ClipVoice : un dossier de clips par langue (addendum 1.0 C)', () => {
  const output = { ctx: { decodeAudioData: async () => null }, out: {} } as unknown as VoiceOutput;
  const clipsOf = (list: string[]) => {
    const load = vi.fn<(url: string) => Promise<ArrayBuffer>>(async () => new ArrayBuffer(8));
    return { load, clips: new ClipVoice(() => output, { list, load }) };
  };

  it('le français à la racine, l’anglais dans « en/ » ; la même clé, deux clips', async () => {
    const { clips, load } = clipsOf(['hello.mp3', 'bye.mp3', 'en/hello.mp3']);
    clips.speak({ key: 'hello', text: '' }, () => undefined);
    clips.locale = 'en';
    expect(clips.has('hello')).toBe(true);
    clips.speak({ key: 'hello', text: '' }, () => undefined);
    await Promise.resolve();
    const urls = load.mock.calls.map(([url]) => url);
    expect(urls).toEqual([
      expect.stringMatching(/audio\/voice\/hello\.mp3$/),
      expect.stringMatching(/audio\/voice\/en\/hello\.mp3$/),
    ]);
  });

  it('pas de clip dans la langue : la synthèse, jamais le clip français', () => {
    const { clips } = clipsOf(['hello.mp3', 'letsgo.mp3', 'en/hello.mp3']);
    clips.locale = 'en';
    expect(clips.has('letsgo')).toBe(false);
    const { clips: frenchOnly } = clipsOf(['hello.mp3']);
    expect(frenchOnly.available).toBe(true);
    frenchOnly.locale = 'en';
    expect(frenchOnly.available).toBe(false);
  });
});

describe('GameVoice : la voix de la partie', () => {
  const spoken: { text: string; lang: string }[] = [];
  beforeEach(() => {
    spoken.length = 0;
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        lang = '';
        constructor(readonly text: string) {}
      },
    );
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [],
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      cancel: () => undefined,
      speak: (u: { text: string; lang: string }) => spoken.push({ text: u.text, lang: u.lang }),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('dit le texte de la langue, avec le prénom, et note les clés', () => {
    const voice = new GameVoice(
      () => null,
      () => 'Zoé',
    );
    voice.say('bravoName', 'direct');
    voice.setLocale('en');
    voice.say('bravoName', 'direct');
    voice.say('letsgo', 'direct');
    expect(spoken).toEqual([
      { text: 'Bravo Zoé !', lang: 'fr-FR' },
      { text: 'Bravo, Zoé!', lang: 'en-US' },
      { text: "Let's go!", lang: 'en-US' },
    ]);
    expect(voice.log).toEqual(['bravoName', 'bravoName', 'letsgo']);
  });
});
