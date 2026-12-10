/**
 * Fin de session douce (GDD §10.3), dès l'échéance de la session (`SessionClock`) : le
 * crépuscule (20 s), « Le petit train est fatigué… », le prochain aiguillage mène au dépôt (ou,
 * sans aiguillage, au bout de 45 s), le train s'y arrête, s'endort, puis l'écran calme.
 */
export const SESSION_END = {
  /** Le ciel passe au crépuscule en ce temps (s). */
  duskSeconds: 20,
  /** Sans aiguillage passé dans ce délai (s), on rentre quand même. */
  homewardMax: 45,
  /** Endormi : l'écran calme arrive après ce temps (s). */
  finalDelay: 4,
} as const;

export type SessionPhase = 'playing' | 'homeward' | 'arriving' | 'asleep' | 'final';
export type SessionEvent = 'tired' | 'goHome' | 'asleep' | 'final';

export interface SessionInput {
  /** Sur la voie et sans pause (ni dépôt, ni menu parent, ni fondu). */
  readonly playing: boolean;
  /** L'échéance de la session est passée. */
  readonly timeUp: boolean;
  /** Un aiguillage vient d'être franchi. */
  readonly junctionPassed: boolean;
  /** Le train est arrêté au dépôt de fin de session. */
  readonly stoppedAtHome: boolean;
}

/**
 * Les phases de la fin douce (pur). `final` d'emblée : rechargé verrouillé, on retrouve l'écran
 * calme.
 */
export class SessionTimer {
  private t = 0;

  constructor(private phaseValue: SessionPhase = 'playing') {}

  get phase(): SessionPhase {
    return this.phaseValue;
  }

  /** La fin de session est en cours (le train rentre, dort ou attend A). */
  get ending(): boolean {
    return this.phaseValue !== 'playing';
  }

  /** Nouvelle session (A sur l'écran calme). */
  restart(): void {
    this.phaseValue = 'playing';
    this.t = 0;
  }

  update(dt: number, input: SessionInput): SessionEvent | null {
    switch (this.phaseValue) {
      case 'playing':
        if (!input.timeUp || !input.playing) return null;
        this.phaseValue = 'homeward';
        this.t = 0;
        return 'tired';
      case 'homeward':
        this.t += dt;
        if (!input.junctionPassed && this.t < SESSION_END.homewardMax) return null;
        this.phaseValue = 'arriving';
        return 'goHome';
      case 'arriving':
        if (!input.stoppedAtHome) return null;
        this.phaseValue = 'asleep';
        this.t = 0;
        return 'asleep';
      case 'asleep':
        this.t += dt;
        if (this.t < SESSION_END.finalDelay) return null;
        this.phaseValue = 'final';
        return 'final';
      case 'final':
        return null;
    }
  }
}
