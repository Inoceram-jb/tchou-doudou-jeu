import type { AudioManager } from '../audio/AudioManager';
import type { SaveSync } from '../save/SaveSync';
import { SurpriseCard } from '../ui/SurpriseCard';
import type { Priority } from '../voice/VoiceService';
import type { LineKey } from '../voice/voiceLines';
import { openRareBiomes } from '../world/biomes';
import type { World } from '../world/World';
import { isPageParty } from './SurpriseQueue';
import type { SurpriseId } from './UnlockRules';
import { Unlocks } from './Unlocks';

/** Ce dont les surprises ont besoin dans le jeu. */
export interface SurprisesHost {
  readonly save: SaveSync;
  readonly world: World;
  readonly audio: AudioManager;
  say(key: LineKey, priority: Priority): void;
}

/**
 * Surprises (GDD §12) : biomes vus, vérification des règles chaque seconde, cinématique sur la
 * voie seulement (carte, « Surprise ! », fanfare, fête), effets dans le monde.
 */
export class Surprises {
  readonly unlocks: Unlocks;
  private readonly card: SurpriseCard;
  private checkIn = 0;

  constructor(
    uiRoot: HTMLElement,
    private readonly host: SurprisesHost,
    forced: readonly SurpriseId[],
  ) {
    const { save } = host;
    const card = new SurpriseCard(uiRoot);
    this.card = card;
    this.unlocks = new Unlocks(
      {
        progress: () => {
          const p = save.data.progress;
          return {
            firstGoal: save.album.firstGoal,
            alphabetComplete: save.album.restComplete,
            stations: p.stations,
            nights: p.nights,
            whistles: p.whistles,
            biomesSeen: p.biomesSeen,
          };
        },
        saved: () => save.data.progress.unlocked,
        persist: (ids) => save.persistUnlocked(ids),
        show: (c) => {
          // Fête de page (addendum 0.3 §7) : sans carte, « Bravo ! » au lieu de « Surprise ! ».
          if (isPageParty(c)) host.say('bravo', 'direct');
          else {
            card.show(c);
            host.say('surprise', 'direct');
          }
          host.audio.playEdu('fanfare');
          host.world.celebrate();
        },
        hide: () => card.hide(),
      },
      forced,
    );
    // Biomes rares ouverts au chargement : un biome débloqué ensuite (en route, ou forcé par
    // `?unlock=`) est proposé à coup sûr au prochain aiguillage généré.
    const saved = save.data.progress.unlocked;
    host.world.surprises.setRareBiomes(openRareBiomes((id) => saved.includes(id)));
  }

  /**
   * `onTrack` : la loco roule sur la voie (biome vu) ; `voiceFree` : la cinématique attend la
   * fin de la réplique en cours ; `allowed` : sur la voie, sans fondu ni menu parent.
   */
  update(dt: number, onTrack: boolean, voiceFree: boolean, allowed: boolean): void {
    if (onTrack) this.host.save.biomeEntered(this.host.world.biome);
    this.checkIn -= dt;
    if (this.checkIn <= 0) {
      this.checkIn = 1;
      this.unlocks.check();
      this.apply();
    }
    this.unlocks.update(dt, voiceFree, allowed);
  }

  /**
   * Surprises du monde : feux d'artifice de la ville la nuit ; voie arc-en-ciel (option du
   * menu parent, mise en route au déblocage ; avec `?unlock=`, toujours) ; biomes rares
   * proposables aux aiguillages.
   */
  apply(): void {
    const { world, save } = this.host;
    world.surprises.setCityFireworks(this.unlocks.has('cityFireworks'));
    world.surprises.setRainbowTrack(this.unlocks.has('rainbowTrack') && save.rainbowChoice);
    world.surprises.setRareBiomes(openRareBiomes((id) => this.unlocks.has(id)));
  }

  dispose(): void {
    this.card.dispose();
  }
}
