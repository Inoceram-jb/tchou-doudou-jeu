import type { VoiceOutput } from '../audio/AudioManager';
import type { Locale } from '../i18n/locale';
import { ClipVoice, RECORDED_NAME } from './ClipVoice';
import { TtsVoice } from './TtsVoice';
import type { LineKey } from './voiceLines';
import { VoiceService, type Priority } from './VoiceService';

const LOG_SIZE = 400;

/** La voix de la partie : clips enregistrés, synthèse en repli, dans la langue du jeu. */
export class GameVoice {
  /** Répliques demandées (clés), pour les e2e. */
  readonly log: string[] = [];
  private readonly tts = new TtsVoice();
  private readonly clips: ClipVoice;
  private readonly service: VoiceService;

  /** `output` : où jouer les clips ; `playerName` : le prénom réglé dans le menu parent. */
  constructor(
    output: () => VoiceOutput | null,
    private readonly playerName: () => string,
  ) {
    this.clips = new ClipVoice(output);
    this.service = new VoiceService(this.tts, () => performance.now(), this.clips, RECORDED_NAME);
  }

  /** Voix dont le volume suit le mixage. */
  get volumes(): readonly { volume: number }[] {
    return [this.tts, this.clips];
  }

  /** Une réplique est-elle en cours ? */
  get busy(): boolean {
    return this.service.busy;
  }

  /** Les répliques suivantes se disent dans cette langue (addendum 1.0). */
  setLocale(locale: Locale): void {
    this.tts.locale = locale;
    this.clips.locale = locale;
    this.service.locale = locale;
  }

  /** Dit une réplique (ou une suite) avec le prénom réglé dans le menu parent. */
  say(keys: LineKey | readonly LineKey[], priority: Priority = 'normal'): boolean {
    for (const key of typeof keys === 'string' ? [keys] : keys) {
      this.log.push(key);
      if (this.log.length > LOG_SIZE) this.log.shift();
    }
    return this.service.say(keys, { priority, params: { name: this.playerName() } });
  }

  update(): void {
    this.service.update();
  }

  dispose(): void {
    this.tts.dispose();
  }
}
