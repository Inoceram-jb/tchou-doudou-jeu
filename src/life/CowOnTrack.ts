/** Le train s'arrête à cette distance de la vache (m). */
export const COW_STOP_GAP = 6;
/** Freinage doux vers la vache (m/s²). */
const DECEL = 2;
/** Sans réaction, la vache s'en va seule au bout de 5 s d'arrêt (GDD §6.3). */
const PATIENCE_SECONDS = 5;
const LEAVE_SECONDS = 1.6;
/** La voix dit « Oh ! Une vache ! Siffle ! » quand le train arrive à cette distance (m). */
const CALL_OUT_DISTANCE = 40;

export type CowState = 'approach' | 'waiting' | 'leaving' | 'done';

/**
 * Vache sur la voie (GDD §6.3) : le train ralentit tout seul et s'arrête devant elle ; un coup
 * de sifflet la fait partir en trottinant ; sinon elle part d'elle-même au bout de 5 s.
 * **Jamais un blocage.** Logique pure : `speedLimit` est un plafond pour le gouverneur.
 */
export class CowOnTrack {
  private stateValue: CowState = 'approach';
  private timer = 0;
  private whistledValue = false;
  private calledOutValue = false;

  /** `cowS` : abscisse de la vache sur le chemin. */
  constructor(readonly cowS: number) {}

  get state(): CowState {
    return this.stateValue;
  }

  /** La vache est sur la voie (le train doit s'arrêter). */
  get onTrack(): boolean {
    return this.stateValue === 'approach' || this.stateValue === 'waiting';
  }

  get done(): boolean {
    return this.stateValue === 'done';
  }

  /** L'enfant a sifflé pour la faire partir. */
  get whistled(): boolean {
    return this.whistledValue;
  }

  /** La voix l'a annoncée (« Oh ! Une vache ! Siffle ! »). */
  get calledOut(): boolean {
    return this.calledOutValue;
  }

  /** Départ en trottinant : 0 sur la voie, 1 sortie de la voie. */
  get leaveProgress(): number {
    if (this.stateValue === 'leaving') return this.timer / LEAVE_SECONDS;
    return this.stateValue === 'done' ? 1 : 0;
  }

  /** Vitesse avant maximale (m/s) pour s'arrêter en douceur devant elle. */
  speedLimit(front: number): number {
    if (!this.onTrack) return Infinity;
    const room = Math.max(0, this.cowS - COW_STOP_GAP - front);
    return Math.sqrt(2 * DECEL * room);
  }

  /** Renvoie vrai quand la voix doit l'annoncer (une seule fois). */
  update(dt: number, front: number, speed: number): boolean {
    let callOut = false;
    if (this.onTrack && speed < -0.1) this.leave();
    switch (this.stateValue) {
      case 'approach':
        if (!this.calledOutValue && this.cowS - front <= CALL_OUT_DISTANCE) {
          this.calledOutValue = true;
          callOut = true;
        }
        if (this.cowS - COW_STOP_GAP - front <= 2 && Math.abs(speed) < 0.3) {
          this.stateValue = 'waiting';
          this.timer = 0;
          if (!this.calledOutValue) {
            this.calledOutValue = true;
            callOut = true;
          }
        }
        break;
      case 'waiting':
        this.timer += dt;
        if (this.timer >= PATIENCE_SECONDS) this.leave();
        break;
      case 'leaving':
        this.timer += dt;
        if (this.timer >= LEAVE_SECONDS) this.stateValue = 'done';
        break;
      case 'done':
        break;
    }
    return callOut;
  }

  /** Coup de sifflet : elle sort de la voie en trottinant. Renvoie vrai si c'est le cas. */
  whistle(): boolean {
    if (!this.onTrack) return false;
    this.whistledValue = true;
    this.leave();
    return true;
  }

  private leave(): void {
    this.stateValue = 'leaving';
    this.timer = 0;
  }
}
