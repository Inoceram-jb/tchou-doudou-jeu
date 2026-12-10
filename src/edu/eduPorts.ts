import type { PerspectiveCamera } from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { AgentCrowd } from '../life/AgentCrowd';
import type { BaseColor } from '../models/palette';
import type { TrackPath } from '../track/TrackPath';
import type { Train } from '../train/Train';
import type { LineKey } from '../voice/voiceLines';
import type { Priority } from '../voice/VoiceService';
import type { BiomeId } from '../world/biomeIds';
import type { DecorItem } from '../world/chunkDecor';
import type { DecorSpot } from './challengeTarget';
import type { Collected } from './LetterAlbum';

/** Sons de l'éveil (`audio/eduSounds`). */
export type EduSound =
  'pop' | 'cheer' | 'fanfare' | 'stationWhistle' | 'firework' | 'ding' | 'wave' | 'magic';

/** Ce que l'éveil demande au jeu : voix, sons, HUD, sauvegarde. */
export interface EduOutputs {
  say(keys: LineKey | readonly LineKey[], priority?: Priority): void;
  sound(name: EduSound): void;
  /** Lettre attrapée : le HUD la fait voler de (sx, sy) (0 à 1 dans l'écran) jusqu'à sa case. */
  letterCollected(letter: string, collected: Collected | null, sx: number, sy: number): void;
  /** Gare visitée (arrêt complet, GDD §12 : 10 gares = une surprise). */
  stationVisited(): void;
  /** Indice : le B du HUD pulse à l'approche d'une gare. */
  brakeHint(on: boolean): void;
}

/**
 * Le décor du monde, vu par le défi « Où est… ? » : il y pose sa maison (le décor trop proche
 * s'efface, `clearing`), la repeint, la fait sautiller, puis la retire.
 */
export interface EduDecor {
  instances(): Iterable<DecorSpot>;
  addBatch(key: string, items: readonly DecorItem[], clearing?: number): readonly number[];
  removeBatch(key: string): void;
  repaint(id: number, color: BaseColor | null): void;
  /** Le bâtiment sautille (`boing`). */
  poke(id: number, effect: 'boing' | 'blink'): void;
}

/** Ce que l'éveil lit du monde. */
export interface EduWorld {
  readonly decor: EduDecor;
  readonly origin: FloatingOrigin;
  readonly path: TrackPath;
  readonly camera: PerspectiveCamera;
  readonly crowd: AgentCrowd;
  train(): Train;
  ground(x: number, z: number): number;
  /** Un bâtiment de ce rayon peut-il se poser en (x, z) : loin des voies, routes, rivières, gares ? */
  buildable(x: number, z: number, radius: number): boolean;
  biome(): BiomeId;
  /** Vache sur la voie, cortège, aiguillage en approche… : pas de nouveau moment. */
  busy(): boolean;
  night(): boolean;
}
