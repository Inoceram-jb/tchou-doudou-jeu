import type { StickerId } from '../stickers/catalog';
import { BIOME_DEFS } from '../world/biomes';
import { BIOMES, type BiomeId } from '../world/biomeIds';

/**
 * Juke-box (addendum 0.6 §5 quinquies) : la page « musiques » de l'album du dépôt. Une vignette
 * par musique, sans texte : l'autocollant du biome avec un soleil ou une lune, le hangar, la
 * berceuse. Seules les musiques déjà entendues (30 s en tout) se choisissent.
 */
export interface JukeboxTrack {
  /** Clé de la piste (`public/audio/music/<clé>.mp3`). */
  readonly key: string;
  /** Image de la vignette. */
  readonly picture: StickerId;
  /** Soleil ou lune sur la vignette ; `null` : ni l'un ni l'autre. */
  readonly time: 'day' | 'night' | null;
}

export const JUKEBOX_TRACKS: readonly JukeboxTrack[] = [
  ...BIOMES.flatMap((biome): JukeboxTrack[] => [
    { key: BIOME_DEFS[biome].music.day, picture: biome, time: 'day' },
    { key: BIOME_DEFS[biome].music.night, picture: biome, time: 'night' },
  ]),
  { key: 'depot', picture: 'station', time: null },
  { key: 'lullaby', picture: 'night', time: null },
];

/** Clé d'une musique du juke-box (relecture prudente de la sauvegarde). */
export const isJukeboxKey = (v: unknown): v is string => JUKEBOX_TRACKS.some((t) => t.key === v);

/** Une musique compte comme entendue après ce temps de jeu (s), en tout. */
export const HEARD_SECONDS = 30;

/** Temps d'écoute de chaque piste ; signale une piste quand elle devient « entendue ». */
export class MusicListening {
  private readonly heardSet: Set<string>;
  private readonly played = new Map<string, number>();

  constructor(heard: Iterable<string>) {
    this.heardSet = new Set(heard);
  }

  get heard(): ReadonlySet<string> {
    return this.heardSet;
  }

  /** `key` a joué `dt` secondes ; renvoie `key` à l'instant où elle devient entendue. */
  update(dt: number, key: string | null): string | null {
    if (key === null || this.heardSet.has(key)) return null;
    const total = (this.played.get(key) ?? 0) + dt;
    this.played.set(key, total);
    if (total < HEARD_SECONDS) return null;
    this.heardSet.add(key);
    return key;
  }
}

/** La page montre les vignettes en grille de 4 colonnes (`jukebox.css`). */
export const JUKEBOX_COLUMNS = 4;
const ROWS = Math.ceil(JUKEBOX_TRACKS.length / JUKEBOX_COLUMNS);

export type GridMove = 'left' | 'right' | 'up' | 'down';

/**
 * Case voisine dans la grille (essai du jalon E : les quatre flèches s'y déplacent).
 * `'out'` : ← sur la colonne de gauche, → sur celle de droite, on quitte la page ; en haut et
 * en bas, on reste sur place.
 */
export function gridMove(index: number, move: GridMove): number | 'out' {
  const col = index % JUKEBOX_COLUMNS;
  const row = Math.floor(index / JUKEBOX_COLUMNS);
  switch (move) {
    case 'left':
      return col === 0 ? 'out' : index - 1;
    case 'right':
      return col === JUKEBOX_COLUMNS - 1 ? 'out' : index + 1;
    case 'up':
      return row === 0 ? index : index - JUKEBOX_COLUMNS;
    case 'down':
      return row === ROWS - 1 ? index : index + JUKEBOX_COLUMNS;
  }
}

/** Case d'arrivée sur la page, par son bord gauche ou droit, sur la rangée de `index`. */
export function gridEntry(index: number, side: 'left' | 'right'): number {
  const rowStart = index - (index % JUKEBOX_COLUMNS);
  return side === 'left' ? rowStart : rowStart + JUKEBOX_COLUMNS - 1;
}

/**
 * Sauvegarde d'avant le juke-box (v5) : musiques de jour des biomes vus, celles de nuit dès une
 * nuit vécue, et le dépôt (entendu à chaque partie) ; rien si aucune partie n'a été jouée.
 */
export function heardFromProgress(progress: {
  readonly biomesSeen: readonly BiomeId[];
  readonly nights: number;
}): string[] {
  if (progress.biomesSeen.length === 0) return [];
  const keys = progress.biomesSeen.flatMap((b) => {
    const { day, night } = BIOME_DEFS[b].music;
    return progress.nights > 0 ? [day, night] : [day];
  });
  return [...keys, 'depot'];
}
