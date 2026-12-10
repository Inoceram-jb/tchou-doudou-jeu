import type { AudioManager } from '../audio/AudioManager';
import type { GameLanguage } from '../i18n/game/GameLanguage';
import type { InputSystem } from '../input/InputSystem';
import type { CopilotDevice } from '../save/schema';
import type { SaveSync } from '../save/SaveSync';
import type { SessionStateMachine } from '../session/SessionStateMachine';
import { FAST_FORWARD_SECONDS } from '../sky/DayNightCycle';
import type { Surprises } from '../unlocks/Surprises';
import type { World } from '../world/World';
import { BindingsPanel } from './BindingsPanel';
import { bindingsHost } from './bindingsHost';
import type { FpsBadge } from './FpsBadge';
import type { ParentMenuHost } from './ParentMenu';
import { PhotoAlbumPanel, type PhotoAlbumHost } from './PhotoAlbumPanel';
import { StickerAlbumPanel } from './StickerAlbumPanel';
import type { StickerBook } from '../stickers/StickerBook';

/** Ce que le menu parent règle dans le jeu. */
export interface ParentMenuDeps {
  readonly language: GameLanguage;
  readonly save: SaveSync;
  /** Touches de J1 (panneau des touches, addendum 0.2 §7). */
  readonly input: InputSystem;
  readonly session: SessionStateMachine;
  readonly world: World;
  readonly audio: AudioManager;
  readonly surprises: Surprises;
  readonly fpsBadge: FpsBadge;
  /** Photos-souvenirs (addendum 0.2 §8) : l'album les montre, les télécharge, les supprime. */
  readonly photos: PhotoAlbumHost;
  /** Autocollants (addendum 0.3 §7) : l'album, en lecture. */
  readonly stickers: StickerBook;
  /** Nouveau prénom : sauvegarde, album, gares, « Bonjour ». */
  setPlayerName(name: string): void;
  /** Nouveau copilote : sauvegarde, entrées, pointeur. */
  setCopilot(device: CopilotDevice): void;
}

/** Les réglages du menu parent, branchés sur la sauvegarde et le jeu. */
export function parentMenuHost(d: ParentMenuDeps): ParentMenuHost {
  const { save, world, audio } = d;
  return {
    language: d.language,
    locale: () => save.locale,
    setLocale: (locale) => save.setLocale(locale),
    createPanel: (kind, container, closed) => {
      const { text } = d.language;
      switch (kind) {
        case 'bindings':
          return new BindingsPanel(container, bindingsHost(d.input, save), text, closed);
        case 'photos':
          return new PhotoAlbumPanel(container, d.photos, text, closed);
        case 'album':
          return new StickerAlbumPanel(container, (id) => d.stickers.has(id), text, closed);
      }
    },
    name: () => save.playerName,
    setName: (name) => d.setPlayerName(name),
    volumes: () => save.data.settings.volumes,
    setVolume: (key, value) => save.setVolume(key, value),
    sessionMinutes: () => save.data.settings.sessionMinutes,
    setSessionMinutes: (minutes) => {
      save.setSessionMinutes(minutes);
      d.session.setMinutes(minutes);
    },
    autoUnlock: () => save.data.settings.autoUnlock,
    setAutoUnlock: (mode) => {
      save.setAutoUnlock(mode);
      d.session.clock.setAutoUnlock(mode);
    },
    copilot: () => save.copilotDevice,
    setCopilot: (device) => d.setCopilot(device),
    controls: () => save.controls,
    setControls: (setting) => {
      save.setControls(setting);
      d.input.setControls(setting);
    },
    storage: () => save.persistence,
    timeMode: () => save.data.settings.timeMode,
    setTimeMode: (mode) => {
      save.setTimeMode(mode);
      world.cycle.mode = mode;
    },
    timeNow: () => ({
      phase: world.cycle.phase,
      next: world.cycle.advanceTarget,
      paused: d.session.screen === 'depot',
    }),
    advanceTime: () => {
      const cycle = world.cycle;
      if (!cycle.fastForward()) return 'refused';
      audio.playEdu('magic');
      if (d.session.screen !== 'depot') return 'animated';
      // Au dépôt, le monde est en pause : l'heure change d'un coup.
      cycle.update(FAST_FORWARD_SECONDS);
      return 'jumped';
    },
    rainbowTrack: () => (d.surprises.unlocks.has('rainbowTrack') ? save.rainbowChoice : null),
    setRainbowTrack: (on) => {
      save.setRainbowTrack(on);
      d.surprises.apply();
    },
    showFps: () => d.fpsBadge.visible,
    setShowFps: (on) => d.fpsBadge.setVisible(on),
    resetSave: () => {
      save.reset();
      window.location.reload();
    },
    closed: () => undefined,
  };
}
