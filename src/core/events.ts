import type { EventBus } from './EventBus';
import type { ActionEvent } from '../input/actions';
import type { SlotChange } from '../input/PlayerSlots';
import type { JunctionNotice } from '../track/JunctionSystem';
import type { Notch } from '../train/SpeedController';
import type { AgentReaction } from '../life/AgentCrowd';
import type { AnimalSound } from '../life/agentKinds';
import type { Encounter } from '../world/encounters';
import type { HornVoice } from '../wagons/WagonEvents';

/**
 * Catalogue des événements du jeu (GDD §15.3). Chaque jalon y ajoute les siens
 * (WhistleEvent, JunctionApproach, StationStop, LetterCollected…).
 */
export interface GameEvents {
  /** Une action d'un joueur, déjà rate-limitée. */
  action: ActionEvent;
  /** Une manette attribuée, perdue ou retrouvée. */
  controller: SlotChange;
  /** Le cran de vitesse a changé. */
  notch: { readonly notch: Notch };
  /** Coup de sifflet (GDD §6.2) : position absolue de la loco, rayon d'écoute, hauteur. */
  whistle: {
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    readonly pitch: number;
  };
  /** Le train vient de toucher le heurtoir en marche arrière (GDD §5.5). */
  bufferStop: Record<string, never>;
  /** Aiguillage : approche, choix, verrou, passage (GDD §5.4). */
  junction: JunctionNotice;
  /** Agents qui ont réagi à un coup de sifflet (cris, GDD §6.2). */
  agentsReacted: { readonly reactions: readonly AgentReaction[] };
  /** Un cri d'animal à jouer (événements : la vache sur la voie, le wagon bétail). */
  animalSound: {
    readonly sound: AnimalSound;
    /** Cri du wagon bétail : jamais refusé par le chœur (ses wagons répondent à la suite). */
    readonly wagon?: boolean;
  };
  /** Un klaxon de petites voitures (porte-voitures au passage à niveau, addendum 0.3 §8). */
  horn: { readonly voice: HornVoice };
  /** Le jet de la citerne, pendant `seconds` (addendum 0.3 §9). */
  spray: { readonly seconds: number };
  /** Le train rencontre quelque chose (autocollants, addendum 0.3 §6). */
  encounter: Encounter;
}

export type GameBus = EventBus<GameEvents>;
