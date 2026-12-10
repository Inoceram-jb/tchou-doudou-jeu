import type { AudioManager } from '../audio/AudioManager';
import type { SaveSync } from '../save/SaveSync';
import type { Hud } from '../ui/Hud';
import type { Priority } from '../voice/VoiceService';
import type { LineKey } from '../voice/voiceLines';
import type { World } from '../world/World';
import type { SessionStateMachine } from './SessionStateMachine';
import { SESSION_END } from './SessionTimer';

/** Ce que la fin de session met en scène dans le jeu. */
export interface SessionEndingHost {
  readonly session: SessionStateMachine;
  readonly world: World;
  readonly hud: Hud;
  readonly audio: AudioManager;
  readonly save: SaveSync;
  say(key: LineKey, priority: Priority): boolean;
  openDepot(fade: boolean): void;
}

/**
 * Fin douce (GDD §10.3) : crépuscule et « fatigué », remise au prochain aiguillage, la loco
 * s'endort (« Bonne nuit le train ! »), verrou et sauvegarde, écran calme ; une fois le verrou
 * levé par le parent, A relance une session.
 */
export class SessionEnding {
  private lastJunctionCount = 0;

  constructor(private readonly host: SessionEndingHost) {}

  /** Un pas logique sur la voie : minuteur de session et ce qu'il déclenche. */
  update(dt: number): void {
    const { session, world, hud, audio } = this.host;
    const count = world.junctionCount;
    const passed = count !== this.lastJunctionCount;
    this.lastJunctionCount = count;
    const event = session.updateSession(dt, {
      junctionPassed: passed,
      stoppedAtHome: world.homeStopped,
    });
    switch (event) {
      case 'tired': {
        world.cycle.settle(SESSION_END.duskSeconds);
        world.quiet();
        this.host.say('tired', 'direct');
        // Un train arrêté (sorti seul du dépôt à l'échéance) rentre doucement à la remise ;
        // plus de recul jusqu'à la remise (un train qui reculait repart en avant).
        const speed = world.train.speedController;
        speed.allowReverse(false);
        if (speed.notch === 0) speed.forceNotch(1);
        break;
      }
      case 'goHome':
        world.goHome();
        break;
      case 'asleep':
        // « Clic » : on éteint les phares pour dormir.
        if (world.headlights.on) audio.playClick();
        world.sleep(true);
        this.host.say('goodnight', 'direct');
        // Verrouillé jusqu'à l'addition du parent (écrit tout de suite, survit au F5).
        session.clock.lock();
        this.host.save.flush();
        break;
      case 'final':
        hud.setSessionOver(true);
        break;
      case null:
        break;
    }
  }

  /** A sur l'écran calme : nouvelle session, au dépôt (écran titre), le matin. */
  restart(): void {
    const { session, world, hud } = this.host;
    hud.setSessionOver(false);
    world.train.speedController.allowReverse(true);
    world.leaveHome();
    world.cycle.wake();
    session.restart();
    this.host.openDepot(true);
  }
}
