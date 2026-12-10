import { COPILOT_ACTIONS, CopilotCooldowns, type CopilotAction } from './CopilotActions';

/** Ce que le copilote peut faire dans le monde. */
export interface CopilotWorld {
  /** Lance l'action ; faux si elle n'a pas sa place maintenant (rien ne se passe). */
  run(action: CopilotAction): boolean;
  /** L'action est-elle possible maintenant (icône du HUD allumée) ? */
  can(action: CopilotAction): boolean;
}

export interface CopilotStatus {
  readonly action: CopilotAction;
  /** 0 juste après usage, 1 rechargée. */
  progress: number;
  available: boolean;
}

/**
 * Le copilote (GDD §11) : chaque action a sa recharge de 5 à 10 s, consommée seulement si
 * l'action a vraiment eu lieu (un défi impossible la nuit ne coûte rien). Logique pure.
 */
export class CopilotController {
  private readonly cooldowns = new CopilotCooldowns();
  private readonly statuses: CopilotStatus[] = COPILOT_ACTIONS.map((action) => ({
    action,
    progress: 1,
    available: true,
  }));

  constructor(private readonly world: CopilotWorld) {}

  /** Appui du copilote à l'instant `now` (s) ; vrai si l'action a eu lieu. */
  handle(action: CopilotAction, now: number): boolean {
    if (!this.cooldowns.ready(action, now)) return false;
    if (!this.world.run(action)) return false;
    this.cooldowns.use(action, now);
    return true;
  }

  /** État de chaque action pour le HUD (tableau réutilisé). */
  status(now: number): readonly CopilotStatus[] {
    for (const s of this.statuses) {
      s.progress = this.cooldowns.progress(s.action, now);
      s.available = this.world.can(s.action);
    }
    return this.statuses;
  }
}
