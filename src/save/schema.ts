import { DEFAULT_BINDINGS, type BindingsSettings } from '../input/bindingSettings';
import type { StickerId } from '../stickers/catalog';
import type { BiomeId } from '../world/biomeIds';
import { DEFAULT_TRAIN, type LocoId, type WagonConfig } from '../train/catalog';

import type { Locale } from '../i18n/locale';
import { DEFAULT_PLAYER_NAME, SCHEMA_VERSION } from './constants';

export {
  DEFAULT_PLAYER_NAME,
  MAX_NAME_LENGTH,
  RECORDED_NAME,
  SAVE_KEY,
  SCHEMA_VERSION,
} from './constants';

export const SESSION_MINUTES = [0, 10, 15, 20] as const;
export type SessionMinutes = (typeof SESSION_MINUTES)[number];
/** Minuteur par défaut (recette M7). */
export const DEFAULT_SESSION_MINUTES: SessionMinutes = 15;
export const COPILOT_DEVICES = ['off', 'pad2', 'keyboard'] as const;
export type CopilotDevice = (typeof COPILOT_DEVICES)[number];
/**
 * Commandes (addendum 0.8 §1) : `auto` = tactile sur un écran tactile sans survol, puis la
 * dernière entrée gagne ; `touch` et `classic` (manette-clavier) : imposées par le parent.
 */
export const CONTROLS_SETTINGS = ['auto', 'touch', 'classic'] as const;
export type ControlsSetting = (typeof CONTROLS_SETTINGS)[number];
export const TIME_MODES = ['cycle', 'day', 'night'] as const;
export type TimeMode = (typeof TIME_MODES)[number];
export const WHISTLE_VARIANTS = ['normal', 'duck'] as const;
export type WhistleVariant = (typeof WHISTLE_VARIANTS)[number];
/** Chapeaux du conducteur (surprise, GDD §12) ; `none` : pas de conducteur à la fenêtre. */
export const HATS = ['none', 'topHat', 'cap', 'crown'] as const;
export type HatId = (typeof HATS)[number];

/** Déverrouillage automatique après une session (menu parent, addendum 0.1.1 §P3). */
export const AUTO_UNLOCKS = ['never', 'nextMorning'] as const;
export type AutoUnlock = (typeof AUTO_UNLOCKS)[number];

/**
 * Session de jeu, en temps absolu (`Date.now()`, addendum 0.1.1 §P2, §P3) : aucune, en cours
 * (de son premier A à son échéance) ou verrouillée après « Bonne nuit le train ! ».
 */
export type SessionRecord =
  | { readonly state: 'idle' }
  | { readonly state: 'running'; readonly startedAt: number; readonly endsAt: number }
  | { readonly state: 'locked'; readonly since: number };

/** Choix décoratifs débloqués : sifflet canard, chapeau du conducteur. */
export interface DriverLook {
  whistle: WhistleVariant;
  hat: HatId;
}

export interface Volumes {
  master: number;
  music: number;
  sfx: number;
  voice: number;
}

export interface SaveData {
  schemaVersion: number;
  /** Menu parent (GDD §3.5). */
  settings: {
    playerName: string;
    /** Langue choisie (page d'accueil, addendum 1.0) ; `null` : celle du navigateur. */
    locale: Locale | null;
    volumes: Volumes;
    /** Minuteur de session ; 0 = désactivé. */
    sessionMinutes: SessionMinutes;
    copilot: CopilotDevice;
    controls: ControlsSetting;
    timeMode: TimeMode;
    /** Voie arc-en-ciel (surprise, option du menu parent). */
    rainbowTrack: boolean;
    autoUnlock: AutoUnlock;
    /** Touches de J1 choisies par le parent (addendum 0.2 §7), par-dessus `bindings.ts`. */
    bindings: BindingsSettings;
  };
  /** Session en cours ou verrou : survit au F5 et à la relance de la PWA. */
  session: SessionRecord;
  /** Train composé au dépôt (GDD §8). */
  train: { loco: LocoId; wagons: WagonConfig[] };
  /** Choix décoratifs débloqués (sifflet canard, chapeau). */
  look: DriverLook;
  /** Progression cumulée entre les sessions (GDD §10, §12). */
  progress: {
    /** Album 1 : lettres du prénom collectées ; album 2 : le reste de l'alphabet. */
    nameLetters: string[];
    alphabet: string[];
    stations: number;
    whistles: number;
    biomesSeen: BiomeId[];
    nights: number;
    unlocked: string[];
    /** Autocollants gagnés (addendum 0.3 §6), pour toujours, dans l'ordre où ils l'ont été. */
    stickers: StickerId[];
    /** Musiques entendues 30 s (juke-box, addendum 0.6 §5 quinquies), dans l'ordre. */
    heardMusic: string[];
  };
}

export function defaultSave(): SaveData {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: {
      playerName: DEFAULT_PLAYER_NAME,
      locale: null,
      volumes: { master: 0.8, music: 0.6, sfx: 0.9, voice: 1 },
      sessionMinutes: DEFAULT_SESSION_MINUTES,
      copilot: 'off',
      controls: 'auto',
      timeMode: 'cycle',
      rainbowTrack: false,
      autoUnlock: 'never',
      bindings: DEFAULT_BINDINGS,
    },
    session: { state: 'idle' },
    train: { loco: DEFAULT_TRAIN.loco, wagons: DEFAULT_TRAIN.wagons.map((w) => ({ ...w })) },
    look: { whistle: 'normal', hat: 'none' },
    progress: {
      nameLetters: [],
      alphabet: [],
      stations: 0,
      whistles: 0,
      biomesSeen: [],
      nights: 0,
      unlocked: [],
      stickers: [],
      heardMusic: [],
    },
  };
}
