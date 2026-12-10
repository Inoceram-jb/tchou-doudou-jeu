import type { AudioManager } from '../audio/AudioManager';
import type { GameBus } from '../core/events';
import type { SaveSync } from '../save/SaveSync';
import { StickerToast } from '../ui/StickerToast';
import type { Priority } from '../voice/VoiceService';
import type { LineKey } from '../voice/voiceLines';
import type { StickerId, StickerPage } from './catalog';
import { PageParties } from './pages';
import { stickerForAgent, stickerForEncounter, stickersFromProgress } from './rules';
import { StickerBook } from './StickerBook';
import { StickerToastQueue } from './StickerToastQueue';

/** Ce dont les autocollants ont besoin dans le jeu. */
export interface StickersHost {
  readonly bus: GameBus;
  readonly save: SaveSync;
  readonly audio: AudioManager;
  /** Éveil en cours (moment, comptage en gare) ou cinématique : la notification attend. */
  readonly world: { readonly busy: boolean };
  say(key: LineKey, priority: Priority): void;
  /** Une page vient d'être complétée : sa fête (file des surprises). */
  party(page: StickerPage): void;
}

/** Le « pop » quand l'autocollant touche le coin (`stickerToast.css`, 16 % de 2 s). */
const STICK_AT = 0.32;
/** « Un autocollant ! » au plus une fois dans ce temps (s) : les premières parties en donnent beaucoup. */
const VOICE_GAP = 20;

/**
 * Autocollants (addendum 0.3 §6) : gagnés à la première rencontre (sifflet qui fait répondre un
 * animal, rencontres du monde, progression relue chaque seconde), sauvegardés aussitôt, puis
 * annoncés un par un par la notification du coin.
 */
export class Stickers {
  readonly book: StickerBook;
  private readonly queue = new StickerToastQueue();
  private readonly parties = new PageParties();
  private readonly toast: StickerToast;
  private readonly offs: (() => void)[];
  private checkIn = 0;
  private stickIn = -1;
  private sinceVoice = VOICE_GAP;

  constructor(
    uiRoot: HTMLElement,
    private readonly host: StickersHost,
    forced: readonly StickerId[],
  ) {
    this.book = new StickerBook(() => host.save.data.progress.stickers, forced);
    this.toast = new StickerToast(uiRoot);
    this.offs = [
      host.bus.on('agentsReacted', (e) =>
        this.earn(e.reactions.map((r) => stickerForAgent(r.kind))),
      ),
      host.bus.on('encounter', (e) => this.earn([stickerForEncounter(e)])),
    ];
  }

  /** Autocollant à l'écran (debug, e2e). */
  get showing(): StickerId | null {
    return this.queue.showing;
  }

  /** `allowed` : sur la voie, en jeu (ni dépôt, ni menu parent, ni fondu). Temps réel. */
  update(dt: number, allowed: boolean): void {
    const { host } = this;
    this.checkIn -= dt;
    if (this.checkIn <= 0) {
      this.checkIn = 1;
      this.earn(stickersFromProgress(host.save.data.progress));
    }
    this.sinceVoice += dt;
    if (this.stickIn >= 0) {
      this.stickIn -= dt;
      if (this.stickIn < 0) host.audio.playEdu('pop');
    }
    const change = this.queue.update(dt, allowed, !host.world.busy);
    if (!change) return;
    if ('hide' in change) {
      this.toast.hide();
      this.stickIn = -1;
      // Notification allée à son terme (pas coupée en quittant la voie) : la fête peut suivre.
      const page = allowed ? this.parties.shown(change.hide) : null;
      if (page) host.party(page);
      return;
    }
    this.toast.show(change.show);
    this.stickIn = STICK_AT;
    if (this.sinceVoice >= VOICE_GAP) {
      this.sinceVoice = 0;
      host.say('stickerNew', 'low');
    }
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.toast.dispose();
  }

  private earn(ids: readonly StickerId[]): void {
    const fresh = this.book.newOnes(ids);
    if (fresh.length === 0) return;
    this.host.save.persistStickers(fresh);
    this.parties.earned(fresh, (id) => this.book.has(id));
    this.queue.push(fresh);
  }
}
