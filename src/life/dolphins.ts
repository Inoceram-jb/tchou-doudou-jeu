import type { Rng } from '../core/Rng';

/**
 * Les dauphins (addendum 0.4, jalon D), logique pure : un banc de 3 à 5 qui nage le long de la
 * voie, sur l'eau profonde, et saute en arc, à tour de rôle, comme une vague ; au sifflet, tout le
 * banc saute. Loin de l'eau profonde (une île, un haut-fond), un dauphin plonge et ne saute pas.
 * Une fois par pont, le banc saute par-dessus, l'un après l'autre. La mise en
 * scène est dans `events/DolphinEvent`.
 */

/** Le banc vient quand un pont de mer commence à cette distance devant le train (m). */
export const DOLPHINS_AHEAD: readonly [number, number] = [40, 200];
/** Un saut : durée (s) et hauteur au sommet, au-dessus de l'eau (m). */
export const JUMP_SECONDS = 1.1;
export const JUMP_HEIGHT = 2;
/** Tangage au sortir de l'eau (rad) : le nez en l'air, puis vers l'eau en replongeant. */
const JUMP_PITCH = 1;
/** Haut de l'aileron au-dessus du milieu du corps (m, dauphin à l'échelle 1,5 de `DolphinEvent`). */
export const FIN_TOP = 1.1;
/**
 * Entre deux sauts, sous l'eau (m, le milieu du corps) : le dos sous la surface, seul l'aileron
 * dépasse. Le saut part de là et y revient.
 */
export const SWIM_DEPTH = -0.8;
/** Loin de l'eau profonde, il plonge jusque-là : l'aileron aussi est sous l'eau. */
export const DIVE_DEPTH = -(FIN_TOP + 0.5);
/** Vitesse à laquelle il plonge ou remonte (m/s). */
const DIVE_SPEED = 2.5;
/** Temps pour plonger de la nage à l'abri (s) : après un saut, il lui faut encore cette eau-là. */
export const DIVE_SECONDS = (SWIM_DEPTH - DIVE_DEPTH) / DIVE_SPEED;
const POD_SIZE: readonly [number, number] = [3, 5];
/** Le plus grand banc (instances du maillage). */
export const POD_MAX = POD_SIZE[1];
/** Premier saut, puis écart entre deux dauphins d'une vague : au moins la durée d'un saut sur
 * (n − 1) écarts, pour qu'ils ne soient jamais tous en l'air sans le sifflet. */
const FIRST_JUMP = 0.6;
const STAGGER = 0.6;
/** Pause entre la fin d'une vague et la suivante (s). */
const PAUSE: readonly [number, number] = [1, 2];
/** Après le saut du sifflet ou la traversée, le banc se remet en vague au bout de… (s). */
const REGROUP = 1;
/**
 * Traversée du pont : écart minimal entre deux dauphins (s), à la file. La scène ne laisse sauter
 * qu'au-dessus du pont : à vitesse moyenne, chacun saute à peu près là où le précédent a sauté.
 */
const LEAP_STAGGER = 0.25;

/**
 * Ce que fait le banc : la vague ; le saut du sifflet ; la traversée du pont. Chaque dauphin a son
 * tour dans les deux derniers (à faire, en cours, fait) ; le banc revient à la vague quand tous
 * l'ont fait.
 */
type Mode = 'wave' | 'cheer' | 'cross';
type Turn = 'none' | 'due' | 'jumping';

export interface Dolphin {
  /** Hauteur au-dessus de l'eau (m) : négative sous l'eau. */
  height: number;
  /** Tangage (rad). */
  pitch: number;
  /** Place dans le banc : de côté et le long de sa route (m). */
  readonly lane: number;
  readonly along: number;
  /** Temps écoulé dans le saut en cours, ou −1 sous l'eau. */
  t: number;
  /** Prochain saut dans… (s), sous l'eau. */
  wait: number;
  turn: Turn;
  /** Eau profonde sous lui et là où il retomberait : écrit par la scène avant chaque pas. */
  deep: boolean;
  /** Côté de la voie, par rapport à celui où le banc est arrivé : −1 après une traversée. */
  side: 1 | -1;
  /** Traversée en cours : de 0 (son côté) à 1 (l'autre côté) ; 0 sinon. */
  across: number;
}

/**
 * Hauteur et tangage à l'instant `t` d'un saut : un arc, de la nage à la nage, qui monte à
 * `apex` en `seconds` (le saut ordinaire par défaut).
 */
export function jumpArc(
  t: number,
  out: { height: number; pitch: number } = { height: 0, pitch: 0 },
  apex = JUMP_HEIGHT,
  seconds = JUMP_SECONDS,
): { height: number; pitch: number } {
  const u = Math.min(1, Math.max(0, t / seconds));
  out.height = SWIM_DEPTH + 4 * (apex - SWIM_DEPTH) * u * (1 - u);
  out.pitch = JUMP_PITCH * (1 - 2 * u);
  return out;
}

/** Durée d'un saut qui monte à `apex` : plus haut, plus long, comme un vrai saut. */
export function leapSeconds(apex: number): number {
  return JUMP_SECONDS * Math.sqrt((apex - SWIM_DEPTH) / (JUMP_HEIGHT - SWIM_DEPTH));
}

export class DolphinPod {
  readonly dolphins: Dolphin[] = [];
  /** D'une vague à la suivante (s). */
  private readonly period: number;
  private mode: Mode = 'wave';
  /** Le banc s'en va : il plonge et ne saute plus. */
  private leaving = false;
  /** Traversée : sommet et durée du saut, et qui peut sauter maintenant (la scène le sait). */
  private leapApex = JUMP_HEIGHT;
  private leapT = JUMP_SECONDS;
  private canLeap: (i: number) => boolean = () => true;
  /** Sauts commencés depuis l'arrivée du banc, dont par-dessus le pont (debug, e2e). */
  jumps = 0;
  leaps = 0;

  constructor(rng: Rng) {
    const count = rng.int(POD_SIZE[0], POD_SIZE[1]);
    this.period = count * STAGGER + rng.range(PAUSE[0], PAUSE[1]);
    for (let i = 0; i < count; i++) {
      // Il arrive caché, et remonte nager s'il est sur l'eau profonde : il surgit.
      this.dolphins.push({
        height: DIVE_DEPTH,
        pitch: 0,
        lane: rng.range(-1.2, 1.2),
        along: -i * 2.4 + rng.range(-0.4, 0.4),
        t: -1,
        wait: FIRST_JUMP + i * STAGGER,
        turn: 'none',
        deep: true,
        side: 1,
        across: 0,
      });
    }
  }

  /** Traversée du pont en cours. */
  get crossing(): boolean {
    return this.mode === 'cross';
  }

  /** Tout le banc est sous l'eau, aileron compris (il peut s'en aller). */
  get hidden(): boolean {
    return this.dolphins.every((d) => d.t < 0 && d.height <= DIVE_DEPTH);
  }

  /** Coup de sifflet : tout le banc saute ; faux pendant un autre saut d'ensemble, ou s'il part. */
  whistle(): boolean {
    if (!this.begin('cheer')) return false;
    for (const d of this.dolphins) if (d.t < 0) d.wait = 0;
    return true;
  }

  /**
   * Traversée du pont : chacun à son tour, du chef de file au dernier, saute par-dessus jusqu'à
   * `apex` (m au-dessus de l'eau) et passe de l'autre côté, dès que `canLeap(i)` le permet.
   */
  cross(apex: number, canLeap: (i: number) => boolean): boolean {
    if (!this.begin('cross')) return false;
    this.leapApex = apex;
    this.leapT = leapSeconds(apex);
    this.canLeap = canLeap;
    this.dolphins.forEach((d, i) => {
      if (d.t < 0) d.wait = i * LEAP_STAGGER;
    });
    return true;
  }

  /** Fin du pont : ceux qui n'ont pas sauté restent de leur côté. */
  cancelCross(): void {
    if (this.mode !== 'cross') return;
    for (const d of this.dolphins) if (d.turn === 'due') this.done(d);
    this.regroup();
  }

  /** Le banc s'en va : chacun finit son saut, puis plonge. */
  leave(): void {
    this.leaving = true;
  }

  update(dt: number): void {
    for (let i = 0; i < this.dolphins.length; i++) {
      const d = this.dolphins[i] as Dolphin;
      if (d.t >= 0) this.fly(d, dt);
      else this.swim(d, i, dt);
    }
    if (this.mode !== 'wave') this.regroup();
  }

  /** Saut d'ensemble (sifflet, traversée) : chacun a son tour à faire. */
  private begin(mode: Mode): boolean {
    if (this.mode !== 'wave' || this.leaving) return false;
    this.mode = mode;
    for (const d of this.dolphins) d.turn = 'due';
    return true;
  }

  /** En l'air : l'arc, puis il replonge (de l'autre côté, s'il traversait). */
  private fly(d: Dolphin, dt: number): void {
    d.t += dt;
    const leap = this.mode === 'cross' && d.turn === 'jumping';
    const seconds = leap ? this.leapT : JUMP_SECONDS;
    if (d.t < seconds) {
      jumpArc(d.t, d, leap ? this.leapApex : JUMP_HEIGHT, seconds);
      if (leap) d.across = d.t / seconds;
      return;
    }
    d.t = -1;
    d.height = SWIM_DEPTH;
    d.pitch = 0;
    if (leap) {
      d.side = d.side === 1 ? -1 : 1;
      d.across = 0;
    }
    // La vague reprend ; il ressaute aussitôt pour le sifflet ou la traversée s'il ne l'a pas
    // encore fait, ou il attend que tout le banc ait fait le sien.
    if (d.turn === 'due') d.wait = 0;
    else if (d.turn === 'jumping') this.done(d);
    else d.wait = this.period - JUMP_SECONDS;
  }

  /** Sous l'eau : il remonte nager sur l'eau profonde, plonge ailleurs, et saute à son heure. */
  private swim(d: Dolphin, i: number, dt: number): void {
    const deep = d.deep && !this.leaving;
    d.height = deep
      ? Math.min(SWIM_DEPTH, d.height + DIVE_SPEED * dt)
      : Math.max(DIVE_DEPTH, d.height - DIVE_SPEED * dt);
    d.wait -= dt;
    if (d.wait > 0) return;
    // Loin de l'eau profonde, il a déjà commencé à plonger : il n'est pas prêt.
    const ready = d.height >= SWIM_DEPTH;
    if (this.mode === 'cross' && d.turn === 'due') {
      // Il attend son tour de traverser : là où il peut sauter par-dessus le pont.
      if (ready && this.canLeap(i)) this.jump(d);
      else d.wait = 0;
    } else if (ready) this.jump(d);
    else if (d.turn === 'due') this.done(d);
    else d.wait = this.period;
  }

  private jump(d: Dolphin): void {
    d.t = 0;
    this.jumps++;
    if (d.turn !== 'due') return;
    d.turn = 'jumping';
    if (this.mode === 'cross') this.leaps++;
  }

  /** Son tour est fait : il attend les autres. */
  private done(d: Dolphin): void {
    d.turn = 'none';
    d.wait = Infinity;
  }

  /** Quand tout le banc a fait son tour, il repart en vague, chacun à son tour. */
  private regroup(): void {
    for (const d of this.dolphins) if (d.turn !== 'none') return;
    this.mode = 'wave';
    this.dolphins.forEach((d, i) => (d.wait = REGROUP + i * STAGGER));
  }
}
