import type { EduOutputs } from '../edu/EduSystem';
import type { LetterAlbum } from '../edu/LetterAlbum';
import type { AnimalSound } from '../life/agentKinds';
import type { JunctionNotice } from '../track/JunctionSystem';
import type { Priority } from '../voice/VoiceService';
import type { LineKey } from '../voice/voiceLines';
import type { HornVoice } from '../wagons/WagonEvents';
import type { Encounter } from './encounters';

/** Ce que le monde fait savoir au jeu (voix, sons, HUD, sauvegarde), et ce qu'il lui demande. */
export interface WorldListener {
  onBufferStop(): void;
  onJunction(notice: JunctionNotice): void;
  /**
   * Réplique d'un événement spontané (« Oh ! Une vache ! Siffle ! », chiffre de l'avion…) ;
   * `direct` par défaut, `low` pour « Des dauphins ! ».
   */
  say(key: LineKey, priority?: Priority): void;
  /** Cri d'animal d'un événement (la vache sur la voie, le wagon bétail : `wagon`). */
  animal(sound: AnimalSound, wagon?: boolean): void;
  /** Klaxon de petites voitures (porte-voitures au passage à niveau). */
  horn(voice: HornVoice): void;
  /** « Pschhh » du jet de la citerne, pendant `seconds`. */
  spray(seconds: number): void;
  /** Un coup de la cloche du passage à niveau, à ce niveau (0 à 1). */
  crossingBell(level: number): void;
  /** Les grelots du traîneau du Père Noël (0.8.1). */
  sleighBells(): void;
  /** Une cinématique de surprise est à l'écran (pas d'averse qui commence, addendum 0.3 §4). */
  cinematic(): boolean;
  /** La fin de session est en cours (dès « fatigué ») : plus d'événement de wagon (0.3 §8). */
  ending(): boolean;
  /** Le train rencontre quelque chose (autocollants, addendum 0.3 §6). */
  encounter(e: Encounter): void;
  /** L'éveil (M5) : voix, sons, HUD, sauvegarde ; l'album et le prénom. */
  readonly edu: EduOutputs & { album(): LetterAlbum; playerName(): string };
}
