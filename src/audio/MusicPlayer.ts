import { MUSIC_FADE } from './music';

interface Deck {
  readonly el: HTMLAudioElement;
  readonly gain: GainNode;
  key: string | null;
  /** Fin du fondu de sortie (temps du contexte) : l'élément est alors mis en pause. */
  stopAt: number | null;
}

/**
 * Lecteur de musique (GDD §17.1) : deux éléments `<audio>` (lecture en flux, sans décoder
 * 3 min de musique en mémoire) branchés sur le contexte audio du jeu, donc sous le
 * compresseur et le limiteur du maître. Fondu enchaîné de 4 s d'une piste à l'autre ; une
 * piste se relance sur elle-même par le même fondu, 4 s avant sa fin (les pistes ne bouclent
 * pas d'elles-mêmes).
 */
export class MusicPlayer {
  private readonly decks: [Deck, Deck];
  private active = 0;
  private current: string | null = null;

  constructor(
    private readonly ctx: AudioContext,
    out: AudioNode,
    private readonly url: (key: string) => string,
  ) {
    const deck = (): Deck => {
      const el = new Audio();
      el.preload = 'auto';
      const gain = ctx.createGain();
      gain.gain.value = 0;
      ctx.createMediaElementSource(el).connect(gain).connect(out);
      return { el, gain, key: null, stopAt: null };
    };
    this.decks = [deck(), deck()];
  }

  /** Piste voulue (`null` = silence) : fondu enchaîné si elle change. */
  play(key: string | null): void {
    if (key === this.current) return;
    this.current = key;
    this.crossfade(key);
  }

  /** À chaque image : relance la piste avant sa fin, coupe les pistes éteintes. */
  update(): void {
    const now = this.ctx.currentTime;
    for (const d of this.decks) {
      if (d.stopAt !== null && now >= d.stopAt) {
        d.stopAt = null;
        d.key = null;
        d.el.pause();
      }
    }
    const deck = this.decks[this.active] as Deck;
    const { el } = deck;
    if (deck.key !== null && deck.stopAt === null && Number.isFinite(el.duration)) {
      if (el.duration > 2 * MUSIC_FADE && el.currentTime >= el.duration - MUSIC_FADE) {
        this.crossfade(deck.key);
      }
    }
  }

  dispose(): void {
    for (const d of this.decks) {
      d.el.pause();
      d.el.removeAttribute('src');
      d.gain.disconnect();
    }
  }

  private crossfade(key: string | null): void {
    const now = this.ctx.currentTime;
    const old = this.decks[this.active] as Deck;
    if (old.key !== null) {
      fade(old.gain, now, 0);
      old.stopAt = now + MUSIC_FADE;
    }
    if (key === null) return;
    this.active = 1 - this.active;
    const deck = this.decks[this.active] as Deck;
    deck.key = key;
    deck.stopAt = null;
    deck.el.src = this.url(key);
    deck.el.currentTime = 0;
    deck.gain.gain.cancelScheduledValues(now);
    deck.gain.gain.setValueAtTime(0, now);
    fade(deck.gain, now, 1);
    deck.el.play().catch(() => undefined);
  }
}

function fade(gain: GainNode, now: number, to: number): void {
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(to, now + MUSIC_FADE);
}
