import type { Locale } from '../i18n/locale';
import type { Utterance, VoiceBackend } from './VoiceService';

/** Langue demandée à la synthèse, pour chaque langue du jeu. */
const SPEECH_LANG: Readonly<Record<Locale, string>> = { fr: 'fr-FR', en: 'en-US' };

/**
 * La voix du navigateur pour une langue : une voix locale (disponible hors ligne) d'abord, et
 * celle du pays demandé avant les autres ; `null` s'il n'en a aucune dans cette langue.
 */
export function pickVoice(
  voices: readonly SpeechSynthesisVoice[],
  locale: Locale,
): SpeechSynthesisVoice | null {
  // Android écrit « en_US ».
  const langOf = (v: SpeechSynthesisVoice): string => v.lang.replace('_', '-').toLowerCase();
  const wanted = SPEECH_LANG[locale].toLowerCase();
  const rank = (v: SpeechSynthesisVoice): number =>
    (v.localService ? 0 : 2) + (langOf(v) === wanted ? 0 : 1);
  return (
    voices.filter((v) => langOf(v).startsWith(locale)).sort((a, b) => rank(a) - rank(b))[0] ?? null
  );
}

/**
 * Voix de synthèse du navigateur (`speechSynthesis`), repli quand aucun clip n'est enregistré
 * (GDD §17.3). Ne parle qu'après une activation utilisateur : sinon le navigateur refuse et le
 * jeu reste silencieux.
 */
export class TtsVoice implements VoiceBackend {
  /** Volume (0 à 1) : menu parent, maître compris. */
  volume = 1;
  private currentLocale: Locale = 'fr';
  private voice: SpeechSynthesisVoice | null = null;
  private readonly synth: SpeechSynthesis | null =
    typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

  private readonly onVoicesChanged = (): void => {
    this.voice = pickVoice(this.synth?.getVoices() ?? [], this.currentLocale);
  };

  constructor() {
    if (!this.synth) return;
    this.onVoicesChanged();
    this.synth.addEventListener('voiceschanged', this.onVoicesChanged);
  }

  set locale(locale: Locale) {
    this.currentLocale = locale;
    this.onVoicesChanged();
  }

  get available(): boolean {
    return this.synth !== null && (navigator.userActivation?.hasBeenActive ?? true);
  }

  speak({ text }: Utterance, onEnd: () => void): void {
    if (!this.synth) {
      onEnd();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = SPEECH_LANG[this.currentLocale];
    if (this.voice) utterance.voice = this.voice;
    utterance.rate = 0.95;
    utterance.pitch = 1.1;
    utterance.volume = this.volume;
    utterance.onend = onEnd;
    utterance.onerror = onEnd;
    this.synth.speak(utterance);
  }

  cancel(): void {
    this.synth?.cancel();
  }

  dispose(): void {
    this.synth?.removeEventListener('voiceschanged', this.onVoicesChanged);
    this.synth?.cancel();
  }
}
