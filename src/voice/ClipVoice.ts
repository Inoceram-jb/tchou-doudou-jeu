import files from 'virtual:audio-files';
import type { VoiceOutput } from '../audio/AudioManager';
import { clipVolume } from '../audio/music';
import type { Locale } from '../i18n/locale';
import type { LineKey } from './voiceLines';
import type { ClipBackend, Utterance } from './VoiceService';

/**
 * Prénom dit dans les clips enregistrés (`bravoName.mp3`, `letter_name_D.mp3`…). Les
 * répliques avec le prénom ne prennent le clip que si le prénom réglé est celui-ci (sinon, le
 * clip sans prénom s'il existe, ou la synthèse vocale : GDD §17.3).
 */
export { RECORDED_NAME } from '../save/schema';

/** `hello.mp3` (français), `en/hello.mp3` : la langue, puis la clé. */
const CLIP_FILE = /^(?:([a-z]{2})\/)?([^./]+)\.(?:mp3|ogg|m4a|wav)$/i;
const ROOT_LOCALE: Locale = 'fr';
/** Clips décodés gardés en mémoire : mono, une seconde environ, ≈ 0,2 Mo chacun. */
const MAX_CLIPS = 48;
/** Un clip qui ne se charge pas à temps passe son tour ; un clip qui ne finit pas, de même. */
const LOAD_TIMEOUT_MS = 3000;
const END_MARGIN_MS = 500;

export interface ClipVoiceOptions {
  readonly list?: readonly string[];
  readonly load?: (url: string) => Promise<ArrayBuffer>;
  readonly maxClips?: number;
}

const fetchClip = async (url: string): Promise<ArrayBuffer> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.arrayBuffer();
};

/**
 * Répliques enregistrées (GDD §17.3) : `public/audio/voice/<clé>.mp3` (clé sensible à la casse :
 * `letter_D`) en français, `public/audio/voice/<langue>/` pour les autres langues ; listées au build par le plugin `virtual:audio-files` : un fichier absent n'est
 * jamais demandé. Lues par le contexte audio du jeu (`AudioManager.voiceOutput`), comme les
 * bruitages : sur iPad et iPhone (retour de test après 0.8 D), un élément `<audio>` neuf par
 * réplique se taisait parfois plusieurs minutes, quand les bruitages, eux, sonnaient toujours.
 * Décodés à la demande, gardés en mémoire (les plus récents). Une réplique ne bloque jamais la
 * voix : délai de chargement, et fin assurée après la durée du clip (contexte coupé en route).
 */
export class ClipVoice implements ClipBackend {
  /** Volume (0 à 1) : menu parent, maître compris. */
  volume = 1;
  /** Langue des clips ; un clip absent dans cette langue n'est pas pris dans une autre. */
  locale: Locale = ROOT_LOCALE;
  /** Adresse de chaque clip, par `langue/clé`. */
  private readonly urls = new Map<string, string>();
  private readonly localesWithClips = new Set<string>();
  /** Clips décodés (ou en cours), par adresse, du plus ancien au plus récemment servi. */
  private readonly decoded = new Map<string, Promise<AudioBuffer | null>>();
  private readonly load: (url: string) => Promise<ArrayBuffer>;
  private readonly maxClips: number;
  private source: AudioBufferSourceNode | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Une réplique coupée ne joue plus et ne rappelle plus sa fin. */
  private turn = 0;

  constructor(
    private readonly output: () => VoiceOutput | null,
    options: ClipVoiceOptions = {},
  ) {
    this.load = options.load ?? fetchClip;
    this.maxClips = options.maxClips ?? MAX_CLIPS;
    for (const file of options.list ?? files.voice) {
      const match = CLIP_FILE.exec(file);
      if (!match) continue;
      const locale = match[1] ?? ROOT_LOCALE;
      const path = file.split('/').map(encodeURIComponent).join('/');
      this.urls.set(`${locale}/${match[2]}`, `${import.meta.env.BASE_URL}audio/voice/${path}`);
      this.localesWithClips.add(locale);
    }
  }

  private urlOf(key: string): string | undefined {
    return this.urls.get(`${this.locale}/${key}`);
  }

  /** Des clips dans cette langue, et le contexte audio qui tourne (sinon : la synthèse). */
  get available(): boolean {
    return this.localesWithClips.has(this.locale) && this.output() !== null;
  }

  has(key: LineKey): boolean {
    return this.urlOf(key) !== undefined;
  }

  speak({ key }: Utterance, onEnd: () => void): void {
    this.cancel();
    const url = this.urlOf(key);
    const output = this.output();
    if (!url || !output) {
      onEnd();
      return;
    }
    const turn = this.turn;
    const done = (): void => {
      if (turn !== this.turn) return;
      this.cancel();
      onEnd();
    };
    this.arm(done, LOAD_TIMEOUT_MS);
    void this.buffer(output.ctx, url).then((buffer) => {
      if (turn !== this.turn) return;
      if (buffer) this.play(output, buffer, done);
      else done();
    });
  }

  cancel(): void {
    this.turn++;
    clearTimeout(this.timer);
    const source = this.source;
    this.source = null;
    source?.stop();
  }

  private play({ ctx, out }: VoiceOutput, buffer: AudioBuffer, done: () => void): void {
    const gain = ctx.createGain();
    gain.gain.value = clipVolume(this.volume);
    gain.connect(out);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    source.onended = () => {
      gain.disconnect();
      done();
    };
    source.start();
    this.source = source;
    this.arm(done, buffer.duration * 1000 + END_MARGIN_MS);
  }

  private arm(done: () => void, ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(done, ms);
  }

  /** Le clip décodé (partagé s'il est en cours), ou `null` s'il est illisible (redemandé). */
  private buffer(ctx: BaseAudioContext, url: string): Promise<AudioBuffer | null> {
    let clip = this.decoded.get(url);
    this.decoded.delete(url);
    clip ??= this.load(url)
      .then((data) => ctx.decodeAudioData(data))
      .catch(() => {
        this.decoded.delete(url);
        return null;
      });
    this.decoded.set(url, clip);
    if (this.decoded.size > this.maxClips) {
      const oldest = this.decoded.keys().next().value;
      if (oldest !== undefined) this.decoded.delete(oldest);
    }
    return clip;
  }
}
