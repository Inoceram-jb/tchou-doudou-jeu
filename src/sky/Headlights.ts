import type { Action } from '../input/actions';

/**
 * Phares du train (GDD §3.1, §6.4) : allumés automatiquement la nuit. L'enfant peut les
 * allumer (croix ↑), les éteindre (croix ↓) ou les basculer (H au clavier) ; son choix tient
 * jusqu'au prochain passage jour ↔ nuit, puis l'automatique reprend. Le train qui dort (fin de
 * session) les éteint.
 */
export class Headlights {
  private auto = false;
  private manual: boolean | null = null;
  private asleep = false;

  get on(): boolean {
    return !this.asleep && (this.manual ?? this.auto);
  }

  /** L'ampoule, posée sur le nez, cacherait la bouche du train qui dort, vu de face. */
  get bulbShown(): boolean {
    return !this.asleep;
  }

  /** Fin de session : le train s'endort, phares éteints (au réveil, ils reprennent). */
  sleep(on: boolean): void {
    this.asleep = on;
  }

  /** `night` : les lumières de la ville sont allumées (cycle jour/nuit). */
  update(night: boolean): void {
    if (night !== this.auto) this.manual = null;
    this.auto = night;
  }

  /** Renvoie vrai si l'état des phares a changé. */
  press(action: Action): boolean {
    const before = this.on;
    if (action === 'LIGHTS_ON') this.manual = true;
    else if (action === 'LIGHTS_OFF') this.manual = false;
    else if (action === 'LIGHTS_TOGGLE') this.manual = !this.on;
    return this.on !== before;
  }
}
