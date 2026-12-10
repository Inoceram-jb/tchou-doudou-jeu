import type { AudioManager } from '../audio/AudioManager';
import type { EduOutputs } from '../edu/EduSystem';
import type { SaveSync } from '../save/SaveSync';
import type { Priority } from '../voice/VoiceService';
import type { LineKey } from '../voice/voiceLines';
import type { WorldListener } from '../world/WorldListener';
import type { GameBus } from './events';

/** Ce que le jeu prête au monde pour l'écouter. */
export interface WorldListenerDeps {
  readonly bus: GameBus;
  readonly audio: AudioManager;
  readonly save: SaveSync;
  say(keys: LineKey | readonly LineKey[], priority?: Priority): void;
  /** Une cinématique de surprise est à l'écran. */
  cinematic(): boolean;
  /** La fin de session est en cours. */
  ending(): boolean;
  letterCollected: EduOutputs['letterCollected'];
  brakeHint(on: boolean): void;
}

/** Le monde parle au jeu : bus, voix, sons, sauvegarde, HUD. */
export function worldListener(d: WorldListenerDeps): WorldListener {
  const { bus, audio, save } = d;
  return {
    onBufferStop: () => bus.emit('bufferStop', {}),
    onJunction: (notice) => bus.emit('junction', notice),
    say: (key, priority = 'direct') => d.say(key, priority),
    animal: (sound, wagon) => bus.emit('animalSound', { sound, wagon }),
    horn: (voice) => bus.emit('horn', { voice }),
    spray: (seconds) => bus.emit('spray', { seconds }),
    crossingBell: (level) => audio.playCrossingBell(level),
    sleighBells: () => audio.playSleighBells(),
    cinematic: () => d.cinematic(),
    ending: () => d.ending(),
    encounter: (e) => bus.emit('encounter', e),
    edu: {
      album: () => save.album,
      playerName: () => save.playerName,
      say: (keys, priority) => d.say(keys, priority),
      sound: (name) => audio.playEdu(name),
      letterCollected: (letter, collected, sx, sy) => d.letterCollected(letter, collected, sx, sy),
      stationVisited: () => save.countStation(),
      brakeHint: (on) => d.brakeHint(on),
    },
  };
}
