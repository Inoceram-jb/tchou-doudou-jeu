import type { AudioManager } from '../audio/AudioManager';
import type { GameSound } from '../audio/GameSound';
import { PALETTE } from '../models/palette';
import type { SaveSync } from '../save/SaveSync';
import type { StickerBook } from '../stickers/StickerBook';
import type { TrainConfig } from '../train/catalog';
import type { Hud } from '../ui/Hud';
import { DepotStickerAlbum } from '../ui/StickerAlbumPanel';
import type { Surprises } from '../unlocks/Surprises';
import type { LineKey } from '../voice/voiceLines';
import type { World } from '../world/World';
import { DepotController, type DepotView } from './DepotController';

/** Ce que le dépôt prend au jeu. */
export interface DepotDeps {
  readonly view: DepotView;
  readonly uiRoot: HTMLElement;
  readonly save: SaveSync;
  readonly world: World;
  readonly audio: AudioManager;
  /** Musique : juke-box et musiques déjà entendues. */
  readonly sound: GameSound;
  readonly hud: Hud;
  readonly surprises: Surprises;
  /** Autocollants gagnés (et ceux de `?stickers=`) : l'album les montre. */
  readonly stickers: StickerBook;
  /** Réplique en réponse directe à l'enfant. */
  say(key: LineKey): void;
  /** Le train est sorti du hangar. */
  done(config: TrainConfig): void;
}

/**
 * Le dépôt branché sur le jeu (GDD §8.3) : sons, voix, HUD, sauvegarde du sifflet et du
 * chapeau, et l'album d'autocollants que Menu ouvre (addendum 0.3 §7).
 */
export function createDepot(d: DepotDeps): DepotController {
  const { save, world, audio, hud } = d;
  const heard = (): ReadonlySet<string> => d.sound.heardMusic;
  const album = new DepotStickerAlbum(d.uiRoot, (id) => d.stickers.has(id), heard);
  return new DepotController(
    d.view,
    {
      say: (key) => d.say(key),
      whistle: (loco, variant) => audio.playWhistle(loco, 1, variant),
      look: (look) => {
        save.saveLook(look);
        world.setHat(look.hat);
      },
      clack: () => audio.playClack(),
      pop: () => audio.playCouplingTacs(1),
      showCount: (count, color) => hud.showCount(count, PALETTE[color]),
      album: (page) => {
        album.set(page);
        hud.setDepotAlbum(page !== null);
      },
      jukeboxSelect: (key) => album.select(key),
      jukeboxPlay: (key) => {
        album.play(key);
        d.sound.jukebox = key;
      },
      done: (config) => d.done(config),
    },
    () => save.depotLetters,
    (id) => d.surprises.unlocks.has(id),
    () => save.data.look,
    heard,
  );
}
