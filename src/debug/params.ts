import { BIOMES, type BiomeId } from '../world/biomeIds';
import { FORCED_EVENTS, type ForcedEvent } from '../life/SpontaneousEvents';
import { QUALITY_LEVELS } from './AdaptiveQuality';
import type { MomentKind } from '../edu/EduDirector';
import {
  COPILOT_DEVICES,
  HATS,
  type ControlsSetting,
  type CopilotDevice,
  type HatId,
} from '../save/schema';
import { parseSurprises, type SurpriseId } from '../unlocks/UnlockRules';
import { parseStickers, type StickerId } from '../stickers/catalog';
import { ALPHABET } from '../edu/LetterAlbum';
import { CAMERA_MODES, type CameraMode } from '../camera/CameraRig';
import { cycleTimeAtHour } from '../sky/DayNightCycle';
import { parseWagons, type WagonConfig } from '../train/catalog';
import { localeFromSearch } from '../i18n/locale';
import type { SaveOverrides } from '../save/SaveSync';

const MOMENTS: readonly MomentKind[] = ['balloon', 'count', 'color'];
const FORCED_CONTROLS = ['touch', 'classic'] as const;
const WEATHER_PARAMS = ['rain', 'snow', 'sprinkles', 'clear'] as const;
export type WeatherParam = (typeof WEATHER_PARAMS)[number];
/** `?off=` : faisceau du phare, halos (phare et lampadaires), anticrénelage. */
const OFF_PARTS = ['beam', 'halo', 'aa'] as const;
export type OffPart = (typeof OFF_PARTS)[number];

/** Scène figée (`?freeze=1`) : la logique avance d'abord de `advance` secondes en pas fixes. */
export interface Freeze {
  readonly advance: number;
}

/**
 * Paramètres de debug lus dans l'URL : `?debug`, `?seed=`, `?timescale=`, `?autodrive[=station]`,
 * `?biome=`, `?nodepot`, `?time=`, `?event=`, `?weather=`, `?quality=`, `?edu=`, `?name=`,
 * `?copilot=`, `?controls=`, `?unlock=`, `?stickers=`, `?wagons=`, `?letters=`,
 * `?session=`, `?off=` ; en développement seulement
 * (captures, addendum 0.1.1 §A2) :
 * `?hour=`, `?view=`, `?freeze=1` (avec `?advance=`), `?scene=gallery` (avec `?hat=`),
 * `?scene=padprobe`, `?scene=stickers` (studio de pose des autocollants), `?scene=sounds`
 * (inventaire des sons, addendum 0.6), `?home=1`.
 */
type DriverHat = Exclude<HatId, 'none'>;

const DEV_SCENES = ['gallery', 'padprobe', 'stickers', 'sounds'] as const;
type DevScene = (typeof DEV_SCENES)[number];

export interface DebugParams {
  readonly debug: boolean;
  readonly seed: number | null;
  readonly timeScale: number;
  readonly autodrive: boolean;
  /** `?autodrive=station` : l'autodrive s'arrête à chaque gare (e2e, captures, 0.3 §9). */
  readonly autodriveStation: boolean;
  /** Biome de départ (recette : vérifier chaque biome sans rouler longtemps). */
  readonly biome: BiomeId | null;
  /** La partie commence au dépôt (écran titre) ; `?nodepot` et `?autodrive` le sautent. */
  readonly depot: boolean;
  /** Heure de départ dans le cycle jour/nuit, en secondes (`?time=500` : la nuit). */
  readonly time: number | null;
  /**
   * Événement spontané déclenché quelques secondes après le départ (recette) ; `santa` : le
   * Père Noël, à toute date (il attend que la Lune soit à l'écran).
   */
  readonly event: ForcedEvent | null;
  /**
   * Météo (addendum 0.3 §4) : `rain` ou `snow` = une averse quelques secondes après le départ,
   * quel que soit le biome ; `clear` = jamais de météo ; `null` = le calendrier des averses.
   */
  readonly weather: WeatherParam | null;
  /** Niveau de qualité figé (0 = le plus beau) ; `null` = qualité adaptative. */
  readonly quality: number | null;
  /** Moment d'éveil déclenché quelques secondes après le départ (recette M5). */
  readonly edu: MomentKind | null;
  /** Prénom imposé pour la partie (recette et e2e : la sauvegarde n'est pas modifiée). */
  readonly name: string | null;
  /** Copilote imposé pour la partie (recette M6 et e2e ; la sauvegarde n'est pas modifiée). */
  readonly copilot: CopilotDevice | null;
  /** Commandes imposées pour la partie (`touch`, `classic` ; addendum 0.8, sauvegarde inchangée). */
  readonly controls: Exclude<ControlsSetting, 'auto'> | null;
  /**
   * Surprises débloquées pour la partie, avec leur cinématique (raccourci debug, GDD §13 M7 ;
   * la sauvegarde n'est pas modifiée) : `all` ou une liste.
   */
  readonly unlock: readonly SurpriseId[];
  /** Autocollants possédés pour la partie (`all` ou une liste ; sauvegarde inchangée, 0.3 §6). */
  readonly stickers: readonly StickerId[];
  /** Wagons du train pour la partie (`cattle,cars` ; sauvegarde inchangée, 0.3 §8). */
  readonly wagons: readonly WagonConfig[] | null;
  /** Lettres du wagon-lettres au dépôt (`all` ou `A,B` ; album et sauvegarde inchangés). */
  readonly letters: readonly string[] | null;
  /** Minuteur de session en secondes de jeu (recette et e2e de la fin douce, M7). */
  readonly session: number | null;
  /** Vue de départ (sans transition) ; `null` = la vue habituelle. */
  readonly view: CameraMode | null;
  /** Scène figée pour les captures : plus rien ne bouge après `advance` ; `null` = jeu normal. */
  readonly freeze: Freeze | null;
  /** Au lieu du jeu : `gallery` (galerie des modèles) ou `padprobe` (sonde des manettes). */
  readonly scene: DevScene | null;
  /** `?hat=topHat|cap|crown` : les locos de la galerie avec leur conducteur ; `null` = sans. */
  readonly hat: DriverHat | null;
  /** `?home=1` : la remise de fin de session se dresse tout de suite (captures). */
  readonly home: boolean;
  /**
   * `?off=beam,halo,aa` : ce que le rendu laisse de côté, pour trouver la cause des taches du
   * halo sur l'iPad (addendum 0.8.1 A5) ; lu aussi dans le build (préversion).
   */
  readonly off: readonly OffPart[];
}

/** `?off=beam,halo` : les parties connues, sans doublon, dans l'ordre de `OFF_PARTS`. */
function parseOff(raw: string): readonly OffPart[] {
  const asked = raw.split(',');
  return OFF_PARTS.filter((part) => asked.includes(part));
}

/** `?letters=all` ou `A,B` : dans l'ordre de l'alphabet ; `null` si aucune n'est connue. */
function parseLetters(raw: string): readonly string[] | null {
  if (raw === 'all') return ALPHABET;
  const asked = raw.toUpperCase().split(',');
  const letters = ALPHABET.filter((l) => asked.includes(l));
  return letters.length > 0 ? letters : null;
}

/** `?hour=12` (0 à 24) : heure d'horloge convertie en temps du cycle. */
function parseHour(raw: string | null): number | null {
  if (raw === null || !/^\d+(\.\d+)?$/.test(raw)) return null;
  const hour = Number(raw);
  return hour <= 24 ? cycleTimeAtHour(hour) : null;
}

/** `?freeze=1&advance=20` : avance de 0 à 3600 s (sinon 0) ; `?advance=` seul ne fait rien. */
function parseFreeze(params: URLSearchParams): Freeze | null {
  if (params.get('freeze') !== '1') return null;
  const raw = params.get('advance') ?? '';
  const advance = /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : 0;
  return { advance: advance <= 3600 ? advance : 0 };
}

/** Ce que l'URL impose à la sauvegarde pour la partie ; `?lang=` est lu à part (`i18n/locale`). */
export function saveOverrides(params: DebugParams, search: string): SaveOverrides {
  const { name, copilot, controls, wagons, letters, unlock } = params;
  const rainbowTrack = unlock.includes('rainbowTrack');
  const locale = localeFromSearch(search);
  return { name, copilot, controls, wagons, letters, rainbowTrack, locale };
}

const MAX_UINT32 = 0xffffffff;

/** `?session=30` : fin de session après 30 s de jeu (5 à 3600). */
function parseSession(raw: string | null): number | null {
  if (raw === null || !/^\d+$/.test(raw)) return null;
  const seconds = Number(raw);
  return seconds >= 5 && seconds <= 3600 ? seconds : null;
}

function parseSeed(raw: string | null): number | null {
  if (raw === null || !/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return value <= MAX_UINT32 ? value : null;
}

function parseTimeScale(raw: string | null): number {
  const value = raw === null || raw.trim() === '' ? Number.NaN : Number(raw);
  if (!Number.isFinite(value)) return 1;
  return Math.min(32, Math.max(0.1, value));
}

function parseEvent(raw: string | null): ForcedEvent | null {
  return FORCED_EVENTS.find((e) => e === raw) ?? null;
}

function parseTime(raw: string | null): number | null {
  if (raw === null || !/^\d+(\.\d+)?$/.test(raw)) return null;
  const value = Number(raw);
  return value < 600 ? value : null;
}

function parseQuality(raw: string | null): number | null {
  if (raw === null || !/^\d$/.test(raw)) return null;
  const value = Number(raw);
  return value < QUALITY_LEVELS.length ? value : null;
}

function parseBiome(raw: string | null): BiomeId | null {
  return BIOMES.find((b) => b === raw) ?? null;
}

/** `dev` : serveur de développement (`import.meta.env.DEV`), seul à lire les paramètres de capture. */
export function parseDebugParams(search: string, dev = false): DebugParams {
  const params = new URLSearchParams(search);
  const time = parseTime(params.get('time')) ?? (dev ? parseHour(params.get('hour')) : null);
  return {
    debug: params.has('debug'),
    seed: parseSeed(params.get('seed')),
    timeScale: parseTimeScale(params.get('timescale')),
    autodrive: params.has('autodrive'),
    autodriveStation: params.get('autodrive') === 'station',
    biome: parseBiome(params.get('biome')),
    depot: !params.has('nodepot') && !params.has('autodrive'),
    time,
    event: parseEvent(params.get('event')),
    weather: WEATHER_PARAMS.find((w) => w === params.get('weather')) ?? null,
    quality: parseQuality(params.get('quality')),
    edu: MOMENTS.find((m) => m === params.get('edu')) ?? null,
    name: params.get('name')?.trim().slice(0, 24) || null,
    copilot: COPILOT_DEVICES.find((d) => d === params.get('copilot')) ?? null,
    controls: FORCED_CONTROLS.find((c) => c === params.get('controls')) ?? null,
    unlock: parseSurprises(params.get('unlock') ?? ''),
    stickers: parseStickers(params.get('stickers') ?? ''),
    wagons: parseWagons(params.get('wagons') ?? ''),
    letters: parseLetters(params.get('letters') ?? ''),
    session: parseSession(params.get('session')),
    view: dev ? (CAMERA_MODES.find((m) => m === params.get('view')) ?? null) : null,
    freeze: dev ? parseFreeze(params) : null,
    scene: dev ? (DEV_SCENES.find((s) => s === params.get('scene')) ?? null) : null,
    hat: dev
      ? (HATS.find((h): h is DriverHat => h !== 'none' && h === params.get('hat')) ?? null)
      : null,
    home: dev && params.get('home') === '1',
    off: parseOff(params.get('off') ?? ''),
  };
}
