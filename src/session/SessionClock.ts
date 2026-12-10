import type { AutoUnlock, SessionRecord } from '../save/schema';

/** « Encore un petit tour ! » à ce temps de la fin (ms). */
export const ALMOST_DONE_MS = 2 * 60_000;
const IDLE: SessionRecord = { state: 'idle' };

export interface SessionClockOptions {
  /** Ce que la sauvegarde a retenu (session en cours, verrou). */
  readonly record: SessionRecord;
  /** Durée d'une session (ms) ; 0 : minuteur désactivé. */
  readonly durationMs: number;
  readonly autoUnlock: AutoUnlock;
  /** Heure absolue (ms) : `Date.now`. */
  now(): number;
  /** Écrit l'enregistrement tout de suite (survit au F5). */
  persist(record: SessionRecord): void;
}

/** Ce que l'horloge signale à un pas : la voix de 2 minutes, ou le verrou levé le matin. */
export type SessionClockEvent = 'almostDone' | 'unlocked';

/** Le jour calendaire suivant le verrouillage, à 7 h (heure locale). */
export function nextMorning(since: number): number {
  const d = new Date(since);
  d.setDate(d.getDate() + 1);
  d.setHours(7, 0, 0, 0);
  return d.getTime();
}

/**
 * Minutage absolu de la session (pur, addendum 0.1.1 §P2, §P3) : elle commence au premier A et
 * finit à son échéance, quoi que fasse le jeu (dépôt, menus, onglet masqué, F5) ; après
 * « Bonne nuit », le verrou tient jusqu'à l'addition du parent (ou le lendemain à 7 h).
 */
export class SessionClock {
  private recordValue: SessionRecord;
  private durationMs: number;
  private autoUnlock: AutoUnlock;
  /** La voix de 2 minutes a déjà parlé pour cette session (ou il était trop tard). */
  private warned: boolean;

  constructor(private readonly o: SessionClockOptions) {
    this.durationMs = o.durationMs;
    this.autoUnlock = o.autoUnlock;
    this.recordValue = o.record;
    const now = o.now();
    // Rechargé après l'échéance : la session est finie, donc verrouillée depuis l'échéance.
    if (o.record.state === 'running' && now >= o.record.endsAt) {
      this.write({ state: 'locked', since: o.record.endsAt });
    }
    this.liftIfMorning(now);
    this.warned = this.remaining(now) <= ALMOST_DONE_MS;
  }

  get record(): SessionRecord {
    return this.recordValue;
  }

  get locked(): boolean {
    return this.recordValue.state === 'locked';
  }

  /** L'échéance est passée : la fin douce doit commencer (ou est en cours). */
  get timeUp(): boolean {
    return this.recordValue.state === 'running' && this.o.now() >= this.recordValue.endsAt;
  }

  /** Part du temps qui reste (disque) : 1 avant le premier A, `null` sans minuteur. */
  get left(): number | null {
    const r = this.recordValue;
    switch (r.state) {
      case 'idle':
        return this.durationMs > 0 ? 1 : null;
      case 'running':
        return Math.min(1, Math.max(0, (r.endsAt - this.o.now()) / (r.endsAt - r.startedAt)));
      case 'locked':
        return 0;
    }
  }

  /** Les 2 dernières minutes (le disque pulse). */
  get warning(): boolean {
    const left = this.remaining(this.o.now());
    return left > 0 && left <= ALMOST_DONE_MS;
  }

  /** Premier appui sur Avancer : la session commence (sinon rien). */
  begin(): void {
    if (this.recordValue.state !== 'idle' || this.durationMs <= 0) return;
    const now = this.o.now();
    this.warned = false;
    this.write({ state: 'running', startedAt: now, endsAt: now + this.durationMs });
  }

  /** « Bonne nuit le train ! » : verrouillé. */
  lock(): void {
    this.write({ state: 'locked', since: this.o.now() });
  }

  /** L'addition du parent est juste : plus de verrou (la session suivante attend son A). */
  unlock(): void {
    if (this.locked) this.write(IDLE);
  }

  /**
   * Menu parent : nouveau minuteur. En cours de session, le compte repart de zéro (ou s'arrête
   * avec « désactivé ») ; une fin déjà commencée n'est pas annulée.
   */
  setDuration(ms: number): void {
    this.durationMs = ms;
    if (this.recordValue.state !== 'running' || this.timeUp) return;
    const now = this.o.now();
    this.warned = false;
    this.write(ms > 0 ? { state: 'running', startedAt: now, endsAt: now + ms } : IDLE);
  }

  setAutoUnlock(mode: AutoUnlock): void {
    this.autoUnlock = mode;
  }

  /** À chaque pas, dans tous les états : la voix de 2 minutes, le verrou levé le matin. */
  update(): SessionClockEvent | null {
    const now = this.o.now();
    if (this.liftIfMorning(now)) return 'unlocked';
    if (this.warned || this.recordValue.state !== 'running') return null;
    const left = this.remaining(now);
    if (left > ALMOST_DONE_MS) return null;
    this.warned = true;
    return left > 0 ? 'almostDone' : null;
  }

  /** Temps qui reste (ms) ; l'infini hors session. */
  private remaining(now: number): number {
    return this.recordValue.state === 'running' ? this.recordValue.endsAt - now : Infinity;
  }

  private liftIfMorning(now: number): boolean {
    const r = this.recordValue;
    if (r.state !== 'locked' || this.autoUnlock !== 'nextMorning') return false;
    if (now < nextMorning(r.since)) return false;
    this.write(IDLE);
    return true;
  }

  private write(record: SessionRecord): void {
    this.recordValue = record;
    this.o.persist(record);
  }
}
