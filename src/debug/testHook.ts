import type { ActionEvent } from '../input/actions';
import type { TrainConfig } from '../train/catalog';
import type { CopilotStatus } from '../copilot/CopilotController';
import type { CopilotDevice } from '../save/schema';
import type { DepotTouch } from '../depot/DepotLogic';

/**
 * Point d'accès lu par les tests Playwright (dev ou `?debug` seulement) :
 * l'état du jeu sans passer par l'écran.
 */
export interface TchouTestHook {
  ready: boolean;
  readonly seed: number;
  readonly actions: ActionEvent[];
  /** Rend une frame et compte les couleurs distinctes sur une grille de 7×7 pixels. */
  sampleDistinctColors(): number;
  /** Instantané chiffré de l'état (train, voie, mémoire GPU…). */
  state(): Record<string, number>;
  /** Composition du train sur la voie (loco et wagons). */
  trainConfig(): TrainConfig;
  /** Répliques demandées à la voix depuis le début (clés, dans l'ordre). */
  readonly voice: string[];
  /** Gares vivantes : lettre du fronton, prénom affiché (Gare de {prénom}) ou vide. */
  stations(): { letter: string; name: string }[];
  /** Album de lettres : cases du prénom, cases remplies, lettres de l'album 2 trouvées. */
  album(): { name: string[]; filled: number; rest: string[] };
  /** Clics du copilote : ce qu'ils ont touché (`animal:moo`, `house:sky:building`, `train`, `none`…). */
  readonly touches: string[];
  /** Copilote : périphérique, présent ou non, manette J2, recharges et disponibilités. */
  copilot(): {
    device: CopilotDevice;
    present: boolean;
    p2Pad: number | null;
    status: CopilotStatus[];
  };
  /**
   * Photo-souvenir : photos prises depuis le lancement, photos gardées (IndexedDB, ou mémoire si
   * `persistent` est faux).
   */
  photos(): { taken: number; stored: number; persistent: boolean };
  /** La dernière photo gardée (JPEG encadré, en base64), `null` s'il n'y en a pas (captures). */
  lastPhoto(): Promise<string | null>;
  /** Piste de musique choisie (clé du fichier), `null` = silence. */
  music(): string | null;
  /** Contexte audio : `none` (pas encore d'activation), `suspended` ou `running`. */
  audio(): string;
  /** Surprises disponibles (sauvegarde et `?unlock=`), cinématique en cours. */
  unlocked(): string[];
  surprise(): string | null;
  /** Autocollants possédés (sauvegarde et `?stickers=`), et celui de la notification. */
  stickers(): string[];
  stickerToast(): string | null;
  /** Fin de session : `playing`, `homeward`, `arriving`, `asleep`, `final`. */
  session(): string;
  /** Écran : `depot` (écran titre) ou `world`. */
  screen(): string;
  /** État de la partie (`SessionStateMachine`) : `DEPOT`, `PLAYING`, `ENDING`, `SLEEPING`, `FINAL`. */
  sessionState(): string;
  /**
   * Point de l'écran (−1 à 1) où un clic toucherait un animal, une maison, le train, une
   * montgolfière, un astre.
   */
  screenTarget(
    kind: 'animal' | 'house' | 'train' | 'balloon' | 'santa' | 'moon' | 'sun',
  ): { x: number; y: number } | null;
  /** Dépôt au doigt (0.8 C) : centre à l'écran (−1 à 1) d'une loco, d'une case, d'un véhicule. */
  depotPoint(target: DepotTouch): { x: number; y: number } | null;
}

declare global {
  interface Window {
    __tchou?: TchouTestHook;
  }
}

export function installTestHook(hook: TchouTestHook): void {
  window.__tchou = hook;
}
