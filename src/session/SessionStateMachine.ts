import type { ActionEvent } from '../input/actions';
import type { SessionClock } from './SessionClock';
import {
  SessionTimer,
  type SessionEvent,
  type SessionInput,
  type SessionPhase,
} from './SessionTimer';

/** Durée du fondu crème entre le dépôt et la voie (s), cf. `.hud-fade`. */
export const FADE_SECONDS = 0.35;

/** Écran affiché : le dépôt (écran titre, composition du train) ou la voie. */
export type Screen = 'depot' | 'world';

/**
 * État de la partie (addendum 0.1.1 §3, §P3). Le dépôt prime ; il n'ouvre plus pendant la fin
 * de session, et l'échéance y tombant, le train en sort (`leaveDepotNow`).
 * - `PLAYING` : sur la voie ; `ENDING` : le train rentre à la remise (l'enfant conduit encore) ;
 * - `SLEEPING` : la loco dort (aucune entrée) ; `LOCKED` : l'écran calme, verrouillé (tout
 *   appui appelle un adulte) ; `FINAL` : l'écran calme, déverrouillé (A relance).
 */
export type SessionState = 'DEPOT' | 'PLAYING' | 'ENDING' | 'SLEEPING' | 'LOCKED' | 'FINAL';

/** Par-dessus l'état : le menu parent (le monde est figé) ou le fondu d'un écran à l'autre. */
export type SessionOverlay = 'PARENT_MENU' | 'FADING';

/**
 * Où va une action : bascule ou parcours du menu parent, rien, nouvelle session (écran calme),
 * « Appelle un adulte ! » (verrouillé), magie du copilote, composition au dépôt, conduite.
 */
export type InputRoute =
  | 'menuToggle'
  | 'menuNavigate'
  | 'ignore'
  | 'restart'
  | 'callAdult'
  | 'copilot'
  | 'depot'
  | 'drive';

const STATE_OF_PHASE: Readonly<Record<SessionPhase, SessionState>> = {
  playing: 'PLAYING',
  homeward: 'ENDING',
  arriving: 'ENDING',
  asleep: 'SLEEPING',
  final: 'FINAL',
};

/**
 * États de la partie (pur) : l'écran, le fondu en cours, le menu parent (son état ouvert reste
 * à l'invite du parent), l'horloge de la session et les phases de sa fin ; qui reçoit chaque
 * action. Rechargé verrouillé, on retrouve l'écran calme.
 */
export class SessionStateMachine {
  private screenValue: Screen = 'world';
  private fade: { remaining: number; target: Screen; onCovered: () => void } | null = null;
  private readonly timer: SessionTimer;
  /**
   * Le rappel « Ctrl + P » de la remise n'a plus lieu d'être : le train en est déjà sorti, ou la
   * partie s'est ouverte verrouillée (la relance au dépôt n'est pas le lancement).
   */
  private leftDepot: boolean;

  constructor(
    /** Échéance, verrou : sa propre logique (`begin`, `lock`, `unlock`, disque). */
    readonly clock: SessionClock,
    private readonly menuOpen: () => boolean,
  ) {
    this.timer = new SessionTimer(clock.locked ? 'final' : 'playing');
    this.leftDepot = clock.locked;
  }

  get state(): SessionState {
    if (this.screenValue === 'depot') return 'DEPOT';
    const state = STATE_OF_PHASE[this.timer.phase];
    return state === 'FINAL' && this.clock.locked ? 'LOCKED' : state;
  }

  /** L'échéance est tombée au dépôt : le train doit en sortir (pas sous le menu ni en fondu). */
  get leaveDepotNow(): boolean {
    return this.screenValue === 'depot' && !this.fade && !this.menuOpen() && this.clock.timeUp;
  }

  get overlay(): SessionOverlay | null {
    if (this.menuOpen()) return 'PARENT_MENU';
    return this.fade ? 'FADING' : null;
  }

  get screen(): Screen {
    return this.screenValue;
  }

  /** Phase du minuteur (debug et e2e). */
  get phase(): SessionPhase {
    return this.timer.phase;
  }

  /** La fin de session est en cours (le train rentre, dort ou attend A). */
  get ending(): boolean {
    return this.timer.ending;
  }

  get fading(): boolean {
    return this.fade !== null;
  }

  /** La logique du monde est en pause : au dépôt, ou sous le menu parent. */
  get worldPaused(): boolean {
    return this.screenValue === 'depot' || this.menuOpen();
  }

  /** Sur la voie, sans fondu ni menu parent : clics, mesure de la qualité, cinématiques. */
  get interactive(): boolean {
    return this.screenValue === 'world' && this.overlay === null;
  }

  /** Veille (addendum 0.2 CAM5) : en jeu sur la voie ; ni dépôt, ni menu, ni fondu, ni fin. */
  get idleAllowed(): boolean {
    return this.interactive && this.state === 'PLAYING';
  }

  /**
   * Le gros A pulse : au dépôt tant que la loco n'est pas choisie, sur la voie jusqu'au départ,
   * et sur l'écran calme une fois le verrou levé (jamais verrouillé ni endormi).
   */
  startVisible(choosingLoco: boolean, started: boolean): boolean {
    const state = this.state;
    if (state === 'DEPOT') return choosingLoco;
    return state === 'FINAL' || (!started && (state === 'PLAYING' || state === 'ENDING'));
  }

  /**
   * Change d'écran, tout de suite ou après le fondu ; `onCovered` quand l'écran a changé. Un
   * nouveau fondu remplace celui en cours.
   */
  goTo(screen: Screen, fade: boolean, onCovered: () => void): void {
    if (fade) {
      this.fade = { remaining: FADE_SECONDS, target: screen, onCovered };
      return;
    }
    this.setScreen(screen);
    onCovered();
  }

  private setScreen(screen: Screen): void {
    if (this.screenValue === 'depot' && screen === 'world') this.leftDepot = true;
    this.screenValue = screen;
  }

  /**
   * Rappel « Ctrl + P » pour l'adulte (addendum 0.4.1 A3) : à la remise jusqu'au premier départ
   * du train, et tant que c'est verrouillé ; jamais sous le menu parent ni l'addition.
   */
  get parentHintVisible(): boolean {
    if (this.menuOpen()) return false;
    const state = this.state;
    return state === 'LOCKED' || (state === 'DEPOT' && !this.leftDepot);
  }

  /** Avance le fondu ; vrai à l'image où l'écran a changé (le fondu peut se lever). */
  updateFade(dt: number): boolean {
    const fade = this.fade;
    if (!fade) return false;
    fade.remaining -= dt;
    if (fade.remaining > 0) return false;
    this.fade = null;
    this.setScreen(fade.target);
    fade.onCovered();
    return true;
  }

  /** Fin douce (GDD §10.3) : elle commence à l'échéance, une fois sur la voie, hors fondu. */
  updateSession(dt: number, input: Omit<SessionInput, 'playing' | 'timeUp'>): SessionEvent | null {
    return this.timer.update(dt, {
      playing: this.screenValue === 'world' && !this.fade,
      timeUp: this.clock.timeUp,
      junctionPassed: input.junctionPassed,
      stoppedAtHome: input.stoppedAtHome,
    });
  }

  /** Nouvelle session (A sur l'écran calme). */
  restart(): void {
    this.timer.restart();
  }

  /** Menu parent : nouveau minuteur (le compte repart de zéro). */
  setMinutes(minutes: number): void {
    this.clock.setDuration(minutes * 60_000);
  }

  /** Qui reçoit cette action dans l'état courant. */
  route(e: Pick<ActionEvent, 'action' | 'phase' | 'slot' | 'device'>): InputRoute {
    const press = e.phase === 'press';
    if (e.action === 'PARENT_MENU') return press ? 'menuToggle' : 'ignore';
    switch (this.overlay) {
      case 'PARENT_MENU':
        // La manette parcourt le menu ; le clavier et la souris y agissent directement.
        return press && e.device.startsWith('pad') ? 'menuNavigate' : 'ignore';
      case 'FADING':
        return 'ignore';
      case null:
        break;
    }
    switch (this.state) {
      case 'SLEEPING':
        return 'ignore';
      case 'LOCKED':
        return press ? 'callAdult' : 'ignore';
      case 'FINAL':
        return e.slot === 'P1' && e.action === 'ACCELERATE' && press ? 'restart' : 'ignore';
      case 'DEPOT':
        // Le dépôt est à l'enfant.
        return e.slot === 'P1' ? 'depot' : 'ignore';
      case 'ENDING':
        return e.slot === 'P1' && e.action !== 'DEPOT' ? 'drive' : 'ignore';
      case 'PLAYING':
        if (e.slot === 'P1') return 'drive';
        return press ? 'copilot' : 'ignore';
    }
  }
}
