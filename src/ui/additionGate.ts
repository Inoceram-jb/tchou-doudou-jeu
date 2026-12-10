import type { Rng } from '../core/Rng';
import type { Action } from '../input/actions';

/** Chaque terme de l'addition, bornes comprises (addendum 0.1.1 §P3). */
export const TERM_MIN = 10;
export const TERM_MAX = 49;
/** Après tant d'erreurs : nouvelle addition et attente. */
export const MAX_ERRORS = 3;
export const GATE_WAIT_MS = 30_000;
/** La somme a toujours deux chiffres (20 à 98). */
export const ANSWER_DIGITS = 2;

export interface Addition {
  readonly a: number;
  readonly b: number;
}

/** Ce que répond l'invite : ouverte, faux (on réessaie), ou attendre (3 erreurs). */
export type GateAnswer = 'ok' | 'wrong' | 'wait';

/**
 * L'addition qui garde le menu parent et le verrou (pur) : deux chiffres par terme, jamais de
 * choix multiple ; 3 erreurs donnent une nouvelle addition et 30 s d'attente. L'addition reste
 * la même d'une ouverture à l'autre, jusqu'à la bonne réponse.
 */
export class AdditionGate {
  private questionValue: Addition;
  private errorsValue = 0;
  private waitUntil = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly rng: Rng,
    /** Heure (ms) ; l'attente n'avance pas plus vite avec `?timescale`. */
    private readonly now: () => number,
  ) {
    this.questionValue = this.draw();
  }

  get question(): Addition {
    return this.questionValue;
  }

  get errors(): number {
    return this.errorsValue;
  }

  /** Attente qui reste après 3 erreurs (ms), 0 sinon. */
  waitMs(): number {
    return Math.max(0, this.waitUntil - this.now());
  }

  submit(answer: number): GateAnswer {
    if (this.waitMs() > 0) return 'wait';
    const { a, b } = this.questionValue;
    if (answer === a + b) {
      this.errorsValue = 0;
      this.questionValue = this.draw();
      return 'ok';
    }
    this.errorsValue++;
    if (this.errorsValue < MAX_ERRORS) return 'wrong';
    this.errorsValue = 0;
    this.questionValue = this.draw();
    this.waitUntil = this.now() + GATE_WAIT_MS;
    return 'wait';
  }

  private draw(): Addition {
    return { a: this.rng.int(TERM_MIN, TERM_MAX), b: this.rng.int(TERM_MIN, TERM_MAX) };
  }
}

/** La roue de chiffres de la manette : ↑/↓ change le chiffre, ←/→ la position. */
export class DigitWheel {
  private readonly values: number[] = new Array<number>(ANSWER_DIGITS).fill(0);
  private pos = 0;

  get digits(): readonly number[] {
    return this.values;
  }

  get position(): number {
    return this.pos;
  }

  get value(): number {
    return this.values.reduce((n, d) => n * 10 + d, 0);
  }

  up(): void {
    this.values[this.pos] = ((this.values[this.pos] ?? 0) + 1) % 10;
  }

  down(): void {
    this.values[this.pos] = ((this.values[this.pos] ?? 0) + 9) % 10;
  }

  left(): void {
    this.pos = Math.max(0, this.pos - 1);
  }

  right(): void {
    this.pos = Math.min(ANSWER_DIGITS - 1, this.pos + 1);
  }

  reset(): void {
    this.values.fill(0);
    this.pos = 0;
  }
}

export type GatePadCommand = 'up' | 'down' | 'left' | 'right' | 'submit' | 'close';

/** La manette dans l'invite : croix ↑↓ ←→ (et stick), A pour valider, B pour fermer. */
export function gatePadCommand(action: Action): GatePadCommand | null {
  switch (action) {
    case 'LIGHTS_ON':
      return 'up';
    case 'LIGHTS_OFF':
      return 'down';
    case 'JUNCTION_LEFT':
      return 'left';
    case 'JUNCTION_RIGHT':
      return 'right';
    case 'ACCELERATE':
      return 'submit';
    case 'BRAKE':
      return 'close';
    default:
      return null;
  }
}
