import type { Volumes } from '../save/schema';
import { BIOME_DEFS } from '../world/biomes';
import type { BiomeId } from '../world/biomeIds';

/** Fondu enchaîné entre deux pistes, et pour boucler une piste sur elle-même (GDD §17.1). */
export const MUSIC_FADE = 4;
/** Un changement de biome ou d'heure doit tenir ce temps (s) avant de changer de piste. */
export const MUSIC_SETTLE = 2;
/** La musique reste en fond, sous les effets et la voix. */
export const MUSIC_LEVEL = 0.32;
/** Musique baissée tant que la voix parle. */
export const DUCK_LEVEL = 0.35;
const SFX_LEVEL = 0.9;
/** Les ambiances suivent le curseur des effets, en fond. */
const AMBIENCE_LEVEL = 0.5;
/** L'ambiance baisse un peu tant que la voix parle (la pluie couvrait les voix). */
const AMBIENCE_DUCK = 0.6;
/**
 * Clips enregistrés (−16 LUFS) : bien plus forts que la synthèse vocale (autre prénom que
 * `RECORDED_NAME`). 0,35 = −9 dB (gain linéaire), réglé à l'oreille
 * (0,5 puis 0,4 encore trop forts).
 */
export const CLIP_VOICE_LEVEL = 0.35;

/** Volume d'un clip enregistré pour un niveau de voix donné (`MixLevels.voice`). */
export const clipVolume = (voice: number): number => CLIP_VOICE_LEVEL * clamp01(voice);

/** Ce que joue la musique : la voie (biome, heure), le dépôt, ou la fin de session. */
export interface MusicWish {
  readonly scene: 'world' | 'depot' | 'sleep';
  readonly biome: BiomeId;
  readonly night: boolean;
  /** Piste choisie au juke-box du dépôt (addendum 0.6 §5 quinquies) ; elle prime. */
  readonly jukebox?: string | null;
}

/** Musique d'un biome : ses pistes de jour et de nuit (`public/audio/music/<clé>.mp3`). */
export interface BiomeMusic {
  readonly day: string;
  readonly night: string;
  /**
   * Pistes empruntées tant que les siennes manquent (addendum 0.4) : le fichier du biome, une
   * fois déposé, prend leur place sans code.
   */
  readonly fallback?: { readonly day: string; readonly night: string };
}

/** Piste présente du biome, sinon sa piste de repli, sinon `null` (silence). */
export function biomeTrack(
  music: BiomeMusic,
  night: boolean,
  available: ReadonlySet<string>,
): string | null {
  const own = night ? music.night : music.day;
  if (available.has(own)) return own;
  const fallback = music.fallback && (night ? music.fallback.night : music.fallback.day);
  return fallback !== undefined && available.has(fallback) ? fallback : null;
}

/** Nom du fichier voulu (`public/audio/music/<clé>.mp3`), sans repli. */
export function musicKey(wish: MusicWish): string {
  if (wish.scene === 'depot') return 'depot';
  if (wish.scene === 'sleep') return 'lullaby';
  const { day, night } = BIOME_DEFS[wish.biome].music;
  return wish.night ? night : day;
}

/**
 * Choix de la piste (pur). Dépôt et fin de session : tout de suite. Biome et heure : le
 * changement doit tenir `MUSIC_SETTLE` secondes (une voie qui longe une frontière ne fait pas
 * hésiter la musique). Piste absente : son repli, sinon silence, sans jamais demander le fichier.
 */
export class MusicDirector {
  private current: string | null = null;
  private scene: MusicWish['scene'] | null = null;
  private pending: string | null = null;
  private pendingFor = 0;
  private jukebox: string | null = null;

  constructor(private readonly available: ReadonlySet<string>) {}

  update(dt: number, wish: MusicWish): string | null {
    const wanted = this.playable(wish);
    const jukebox = wish.jukebox ?? null;
    if (this.scene !== wish.scene || this.jukebox !== jukebox) {
      this.scene = wish.scene;
      this.jukebox = jukebox;
      this.current = wanted;
      this.pending = null;
      return this.current;
    }
    if (wanted === this.current) {
      this.pending = null;
      return this.current;
    }
    if (wanted !== this.pending) {
      this.pending = wanted;
      this.pendingFor = 0;
    }
    this.pendingFor += dt;
    if (this.pendingFor >= MUSIC_SETTLE) {
      this.current = wanted;
      this.pending = null;
    }
    return this.current;
  }

  /** Piste présente pour ce vœu : celle du biome ou son repli ; `null` = silence. */
  private playable(wish: MusicWish): string | null {
    if (wish.jukebox && this.available.has(wish.jukebox)) return wish.jukebox;
    if (wish.scene === 'world') {
      return biomeTrack(BIOME_DEFS[wish.biome].music, wish.night, this.available);
    }
    const key = musicKey(wish);
    return this.available.has(key) ? key : null;
  }
}

export interface MixLevels {
  readonly master: number;
  readonly music: number;
  readonly sfx: number;
  readonly ambience: number;
  /** Voix : clips et synthèse ne passent pas par le bus maître, le maître y est inclus. */
  readonly voice: number;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Gains des bus d'après les volumes du menu parent (GDD §3.5) ; `ducked` : la voix parle. */
export function mixLevels(volumes: Volumes, ducked: boolean): MixLevels {
  const master = clamp01(volumes.master);
  const sfx = clamp01(volumes.sfx);
  return {
    master,
    music: MUSIC_LEVEL * clamp01(volumes.music) * (ducked ? DUCK_LEVEL : 1),
    sfx: SFX_LEVEL * sfx,
    ambience: AMBIENCE_LEVEL * sfx * (ducked ? AMBIENCE_DUCK : 1),
    voice: master * clamp01(volumes.voice),
  };
}
