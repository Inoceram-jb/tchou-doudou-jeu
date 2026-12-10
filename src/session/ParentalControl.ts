import type { DepotController } from '../depot/DepotController';
import type { GameLanguage } from '../i18n/game/GameLanguage';
import type { SaveSync } from '../save/SaveSync';
import type { Hud } from '../ui/Hud';
import { SessionHud } from '../ui/SessionHud';
import type { Priority } from '../voice/VoiceService';
import type { LineKey } from '../voice/voiceLines';
import type { World } from '../world/World';
import { SessionClock } from './SessionClock';
import type { SessionStateMachine } from './SessionStateMachine';

/** « Appelle un adulte ! » au plus une fois en ce temps (ms). */
export const CALL_ADULT_MS = 5000;
/** Rechargé verrouillé : le ciel est au crépuscule presque tout de suite (s). */
const RESTORED_DUSK_SECONDS = 0.05;

/** L'horloge de la session, branchée sur la sauvegarde ; `seconds` : `?session=` (recette). */
export function sessionClock(save: SaveSync, seconds: number | null): SessionClock {
  const { settings, session } = save.data;
  return new SessionClock({
    record: session,
    durationMs: (seconds ?? settings.sessionMinutes * 60) * 1000,
    autoUnlock: settings.autoUnlock,
    now: () => Date.now(),
    persist: (record) => save.setSession(record),
  });
}

/** Ce que le contrôle parental touche dans le jeu. */
export interface ParentalHost {
  readonly language: GameLanguage;
  readonly session: SessionStateMachine;
  readonly world: World;
  readonly hud: Hud;
  readonly depot: DepotController;
  say(key: LineKey, priority: Priority): boolean;
}

/**
 * Contrôle parental (addendum 0.1.1 §4) : le disque, « Encore un petit tour ! » à 2 minutes, le
 * train qui sort seul du dépôt à l'échéance, l'écran verrouillé (retrouvé après un F5) et
 * « Appelle un adulte ! ». La fin douce elle-même reste à `SessionEnding`.
 */
export class ParentalControl {
  private readonly sessionHud: SessionHud;
  private lastCallMs = Number.NEGATIVE_INFINITY;

  constructor(
    uiRoot: HTMLElement,
    private readonly host: ParentalHost,
  ) {
    this.sessionHud = new SessionHud(uiRoot);
    host.language.follow((text) => this.sessionHud.setText(text));
  }

  /** Au démarrage, verrouillé : le train dort déjà dans sa remise, au crépuscule. */
  restoreLocked(): boolean {
    const { session, world, hud } = this.host;
    if (session.state !== 'LOCKED') return false;
    world.cycle.settle(RESTORED_DUSK_SECONDS);
    world.quiet();
    world.goHome(true);
    world.sleep(true);
    hud.setSessionOver(true);
    return true;
  }

  /** À chaque pas logique, dans tous les états (le temps de la session ne s'arrête jamais). */
  update(): void {
    const { session, depot } = this.host;
    if (session.clock.update() === 'almostDone') this.host.say('almostDone', 'direct');
    // Le train sort avec ce qui est composé, comme sur Menu.
    if (session.leaveDepotNow) depot.handle('DEPOT', 'press');
  }

  /** Appui sur l'écran verrouillé : la voix au plus toutes les 5 s, la grande personne salue. */
  callAdult(timeMs: number): void {
    if (timeMs - this.lastCallMs < CALL_ADULT_MS) return;
    this.lastCallMs = timeMs;
    this.host.say('callAdult', 'direct');
    this.sessionHud.wave();
  }

  updateHud(): void {
    const { session } = this.host;
    const state = session.state;
    this.sessionHud.setDisc(session.clock.left, session.clock.warning);
    this.sessionHud.setView(
      state === 'LOCKED' ? 'locked' : state === 'SLEEPING' || state === 'FINAL' ? 'calm' : 'play',
    );
    this.sessionHud.setParentHint(session.parentHintVisible);
  }

  dispose(): void {
    this.sessionHud.dispose();
  }
}
