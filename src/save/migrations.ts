import { heardFromProgress, isJukeboxKey } from '../audio/jukebox';
import { isLocale } from '../i18n/locale';
import { sanitizeBindings } from '../input/bindingSettings';
import { isStickerId } from '../stickers/catalog';
import { stickersFromProgress } from '../stickers/rules';
import {
  DEFAULT_WAGON_COLOR,
  isBaseColor,
  isLocoId,
  isWagonKind,
  MAX_WAGONS,
  type WagonConfig,
} from '../train/catalog';
import { BIOMES, type BiomeId } from '../world/biomeIds';
import {
  AUTO_UNLOCKS,
  CONTROLS_SETTINGS,
  COPILOT_DEVICES,
  DEFAULT_PLAYER_NAME,
  DEFAULT_SESSION_MINUTES,
  defaultSave,
  MAX_NAME_LENGTH,
  RECORDED_NAME,
  SCHEMA_VERSION,
  HATS,
  SESSION_MINUTES,
  TIME_MODES,
  WHISTLE_VARIANTS,
  type SaveData,
  type SessionRecord,
} from './schema';

type Raw = Record<string, unknown>;

/**
 * Migrations successives : `MIGRATIONS[n]` fait passer une sauvegarde de la version n à n + 1.
 * La version 0 désigne une sauvegarde sans `schemaVersion` (rien à transformer : la lecture
 * défensive reprend ce qui est valide).
 */
const MIGRATIONS: readonly ((raw: Raw) => Raw)[] = [
  (raw) => raw,
  // v2 : le minuteur passe à 15 min par défaut. Le 0 d'une ancienne sauvegarde était l'ancien
  // défaut (le menu ne proposait pas encore de le changer) ; un 0 choisi depuis reste 0.
  (raw) => {
    const settings = obj(raw.settings);
    if (settings.sessionMinutes !== 0) return raw;
    return { ...raw, settings: { ...settings, sessionMinutes: DEFAULT_SESSION_MINUTES } };
  },
  // v3 : configuration des touches (addendum 0.2 §7). Rien à transformer : `sanitize` donne les
  // touches par défaut à une sauvegarde qui n'en a pas.
  (raw) => raw,
  // v4 : autocollants (addendum 0.3 §6). Ceux déjà mérités sont donnés : les biomes vus, la gare
  // dès une gare visitée, la nuit dès une nuit vécue.
  (raw) => {
    const progress = obj(raw.progress);
    const stickers = stickersFromProgress({
      biomesSeen: biomes(progress.biomesSeen),
      stations: count(progress.stations),
      nights: count(progress.nights),
    });
    return { ...raw, progress: { ...progress, stickers } };
  },
  // v5 : juke-box (addendum 0.6 §5 quinquies). Les musiques sans doute déjà entendues sont données.
  (raw) => {
    const progress = obj(raw.progress);
    const heardMusic = heardFromProgress({
      biomesSeen: biomes(progress.biomesSeen),
      nights: count(progress.nights),
    });
    return { ...raw, progress: { ...progress, heardMusic } };
  },
  // v6 : commandes (addendum 0.8). Rien à transformer : `sanitize` donne `auto` à une sauvegarde
  // qui n'en a pas.
  (raw) => raw,
  // v7 : nouvelle partie sans prénom (addendum 0.9 §3.3). Avant, un prénom absent ou vide valait
  // l'ancien défaut : une sauvegarde qui a des réglages le garde.
  (raw) => {
    if (!isObject(raw.settings)) return raw;
    const name = raw.settings.playerName;
    if (typeof name === 'string' && name.trim() !== '') return raw;
    return { ...raw, settings: { ...raw.settings, playerName: RECORDED_NAME } };
  },
  // v8 : langue (addendum 1.0). Rien à transformer : `sanitize` donne `null` (automatique).
  (raw) => raw,
];

/**
 * Transforme n'importe quoi (absent, corrompu, ancien, d'une version future) en une sauvegarde
 * valide de la version courante. Un champ invalide prend sa valeur par défaut, jamais
 * d'exception (GDD §14).
 */
export function migrate(input: unknown): SaveData {
  let raw: Raw = isObject(input) ? input : {};
  const from = typeof raw.schemaVersion === 'number' ? Math.floor(raw.schemaVersion) : 0;
  for (let v = Math.max(0, from); v < SCHEMA_VERSION; v++) {
    const step = MIGRATIONS[v];
    if (step) raw = step(raw);
  }
  return sanitize(raw);
}

function sanitize(raw: Raw): SaveData {
  const d = defaultSave();
  const settings = obj(raw.settings);
  const volumes = obj(settings.volumes);
  const train = obj(raw.train);
  const look = obj(raw.look);
  const progress = obj(raw.progress);
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: {
      playerName: name(settings.playerName),
      locale: isLocale(settings.locale) ? settings.locale : null,
      volumes: {
        master: unit(volumes.master, d.settings.volumes.master),
        music: unit(volumes.music, d.settings.volumes.music),
        sfx: unit(volumes.sfx, d.settings.volumes.sfx),
        voice: unit(volumes.voice, d.settings.volumes.voice),
      },
      sessionMinutes: oneOf(settings.sessionMinutes, SESSION_MINUTES, d.settings.sessionMinutes),
      copilot: oneOf(settings.copilot, COPILOT_DEVICES, d.settings.copilot),
      controls: oneOf(settings.controls, CONTROLS_SETTINGS, d.settings.controls),
      timeMode: oneOf(settings.timeMode, TIME_MODES, d.settings.timeMode),
      rainbowTrack: settings.rainbowTrack === true,
      autoUnlock: oneOf(settings.autoUnlock, AUTO_UNLOCKS, d.settings.autoUnlock),
      bindings: sanitizeBindings(settings.bindings),
    },
    session: session(raw.session),
    train: {
      loco: isLocoId(train.loco) ? train.loco : d.train.loco,
      wagons: Array.isArray(train.wagons) ? wagons(train.wagons) : d.train.wagons,
    },
    look: {
      whistle: oneOf(look.whistle, WHISTLE_VARIANTS, d.look.whistle),
      hat: oneOf(look.hat, HATS, d.look.hat),
    },
    progress: {
      nameLetters: letterSequence(progress.nameLetters),
      alphabet: letters(progress.alphabet),
      stations: count(progress.stations),
      whistles: count(progress.whistles),
      biomesSeen: biomes(progress.biomesSeen),
      nights: count(progress.nights),
      unlocked: unique(progress.unlocked).filter((u): u is string => typeof u === 'string'),
      stickers: unique(progress.stickers).filter(isStickerId),
      heardMusic: unique(progress.heardMusic).filter(isJukeboxKey),
    },
  };
}

function wagons(list: unknown[]): WagonConfig[] {
  const out: WagonConfig[] = [];
  for (const item of list) {
    if (out.length >= MAX_WAGONS) break;
    const w = obj(item);
    if (!isWagonKind(w.kind)) continue;
    const color = isBaseColor(w.color) ? w.color : DEFAULT_WAGON_COLOR;
    const letter = singleLetter(w.letter);
    out.push(letter ? { kind: w.kind, color, letter } : { kind: w.kind, color });
  }
  return out;
}

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Raw => (isObject(v) ? v : {});

/** Prénom borné ; vide : sans prénom. */
const name = (v: unknown): string =>
  typeof v === 'string' ? v.trim().slice(0, MAX_NAME_LENGTH) : DEFAULT_PLAYER_NAME;

const unit = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? v : fallback;

const instant = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Session en cours ou verrou ; tout le reste (incohérent, inconnu) : aucune session. */
function session(v: unknown): SessionRecord {
  const s = obj(v);
  if (s.state === 'running' && instant(s.startedAt) && instant(s.endsAt)) {
    if (s.endsAt > s.startedAt)
      return { state: 'running', startedAt: s.startedAt, endsAt: s.endsAt };
  }
  if (s.state === 'locked' && instant(s.since)) return { state: 'locked', since: s.since };
  return { state: 'idle' };
}

const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;

function oneOf<T>(v: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(v as T) ? (v as T) : fallback;
}

function singleLetter(v: unknown): string | null {
  return typeof v === 'string' && /^[A-Z]$/.test(v) ? v : null;
}

const unique = (v: unknown): unknown[] => (Array.isArray(v) ? [...new Set(v)] : []);

const biomes = (v: unknown): BiomeId[] =>
  unique(v).filter((b): b is BiomeId => BIOMES.includes(b as BiomeId));

function letters(v: unknown): string[] {
  return unique(v)
    .map(singleLetter)
    .filter((l): l is string => l !== null);
}

/**
 * Album du prénom : les lettres trouvées, dans l'ordre et avec leurs doublons (A-N-N-A).
 * Borné : un prénom de 24 caractères donne au plus 48 lettres (ligatures Æ, Œ dépliées).
 */
function letterSequence(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map(singleLetter)
    .filter((l): l is string => l !== null)
    .slice(0, MAX_NAME_LENGTH * 2);
}
