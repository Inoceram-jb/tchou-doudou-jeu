import type { Locale } from '../i18n/locale';
import { lineText, NO_NAME_LINE, usesName, type LineKey, type LineParams } from './voiceLines';

/** Une réplique à dire : sa clé (le clip) et son texte (la synthèse). */
export interface Utterance {
  readonly key: LineKey;
  readonly text: string;
}

/** Ce que le service attend d'une voix (synthèse ou clips enregistrés). */
export interface VoiceBackend {
  readonly available: boolean;
  speak(utterance: Utterance, onEnd: () => void): void;
  cancel(): void;
}

/** Clips enregistrés (`public/audio/voice/<clé>.mp3`). */
export interface ClipBackend extends VoiceBackend {
  has(key: LineKey): boolean;
}

/**
 * `direct` : réponse immédiate à une action de l'enfant (coupe la réplique en cours).
 * `normal` : attend son tour (au plus une en attente).
 * `low` : abandonnée si une réplique est en cours ou trop récente.
 */
export type Priority = 'direct' | 'normal' | 'low';

export interface SayOptions {
  readonly priority?: Priority;
  readonly params?: LineParams;
}

/** GDD §17.3 : pas plus d'une réplique toutes les 4 s, sauf réponse directe. */
export const MIN_GAP_MS = 4000;

/** Prénom comparé sans casse, sans accents et sans espaces autour. */
const sameName = (a: string, b: string): boolean => {
  const norm = (s: string): string => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return norm(a) === norm(b);
};

/**
 * Service de voix (GDD §17.3) : une seule réplique à la fois, avec priorités et espacement.
 * Une réplique peut être une suite de clés dites d'affilée (« D ! D comme {name} ! »). Chaque
 * clé prend le clip enregistré s'il existe, sinon la voix de synthèse ; une clé avec le
 * prénom ne prend le clip que si le prénom réglé est celui qui a été enregistré. L'horloge est
 * injectée (testable).
 */
export class VoiceService {
  /** Langue du texte dit par la synthèse. */
  locale: Locale = 'fr';
  private speaking = false;
  private lastStartMs = Number.NEGATIVE_INFINITY;
  private queued: { keys: readonly LineKey[]; params: LineParams } | null = null;
  /** Suite en cours : les clés qui restent à dire. */
  private rest: LineKey[] = [];
  private params: LineParams = {};
  private backend: VoiceBackend | null = null;
  /** Une réplique coupée peut encore rappeler sa fin : on ne l'écoute plus. */
  private turn = 0;

  constructor(
    private readonly tts: VoiceBackend,
    private readonly now: () => number,
    private readonly clips: ClipBackend | null = null,
    /** Prénom prononcé dans les clips enregistrés. */
    private readonly recordedName = '',
  ) {}

  /** Renvoie vrai si la réplique est dite tout de suite ou mise en attente. */
  say(keys: LineKey | readonly LineKey[], options: SayOptions = {}): boolean {
    if (!this.tts.available && !this.clips?.available) return false;
    const list = typeof keys === 'string' ? [keys] : keys;
    if (list.length === 0) return false;
    const params = options.params ?? {};
    const priority = options.priority ?? 'normal';
    if (priority === 'direct') {
      this.stop();
      this.start(list, params);
      return true;
    }
    const tooSoon = this.now() - this.lastStartMs < MIN_GAP_MS;
    if (priority === 'low') {
      if (this.speaking || tooSoon) return false;
      this.start(list, params);
      return true;
    }
    if (this.speaking || tooSoon) {
      this.queued = { keys: list, params };
      return true;
    }
    this.start(list, params);
    return true;
  }

  /** Une réplique est-elle en cours ? */
  get busy(): boolean {
    return this.speaking;
  }

  /** À appeler régulièrement : lance la réplique en attente quand c'est son tour. */
  update(): void {
    if (this.queued === null || this.speaking) return;
    if (this.now() - this.lastStartMs < MIN_GAP_MS) return;
    const { keys, params } = this.queued;
    this.queued = null;
    this.start(keys, params);
  }

  private stop(): void {
    if (this.speaking) this.backend?.cancel();
    this.speaking = false;
    this.rest = [];
    this.turn++;
  }

  private start(keys: readonly LineKey[], params: LineParams): void {
    this.lastStartMs = this.now();
    this.params = params;
    this.rest = [...keys];
    this.speakNext();
  }

  /** Dit la clé suivante de la suite, puis la suivante à sa fin. */
  private speakNext(): void {
    const key = this.rest.shift();
    if (key === undefined) {
      this.speaking = false;
      return;
    }
    this.speaking = true;
    const turn = ++this.turn;
    const name = this.params.name ?? '';
    const clips = this.clips?.available === true ? this.clips : null;
    const otherName = usesName(key) && !sameName(name, this.recordedName);
    // Un autre prénom que celui des clips : le clip sans prénom, s'il a été enregistré.
    const noName = otherName ? NO_NAME_LINE[key] : undefined;
    const said = noName !== undefined && clips?.has(noName) ? noName : key;
    const clip = clips?.has(said) === true && (said !== key || !otherName);
    const backend = clip ? (clips as ClipBackend) : this.tts;
    this.backend = backend;
    if (!backend.available) {
      this.speakNext();
      return;
    }
    backend.speak({ key: said, text: lineText(said, this.params, this.locale) }, () => {
      if (turn === this.turn) this.speakNext();
    });
  }
}
