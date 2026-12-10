import type { Rng } from '../core/Rng';
import type { WagonKind } from '../train/catalog';

/** Wagons qui ont un événement (addendum 0.3 §8 et §9). */
export const EVENT_WAGONS = ['cattle', 'cars', 'tank', 'toys'] as const;
export type EventWagon = (typeof EVENT_WAGONS)[number];
const isEventWagon = (kind: WagonKind): kind is EventWagon =>
  (EVENT_WAGONS as readonly WagonKind[]).includes(kind);

/**
 * Ce que l'on peut lancer : l'événement de chaque type, et pour les jouets, le ballon qui
 * s'échappe quand le train passe une gare sans s'arrêter (`toysPass`).
 */
export type WagonScene = EventWagon | 'toysPass';
const SCENE_KIND: Readonly<Record<WagonScene, EventWagon>> = {
  cattle: 'cattle',
  cars: 'cars',
  tank: 'tank',
  toys: 'toys',
  toysPass: 'toys',
};

/**
 * Le calme du monde : `false`, tout peut partir ; `true` (cinématique, fin de session), rien ;
 * `'edu'` (moment d'éveil, gare comprise), seuls les ballons de la gare, qui en font partie.
 */
export type Quiet = boolean | 'edu';
const DURING_EDU: readonly EventWagon[] = ['toys'];
const plays = (kind: EventWagon, quiet: Quiet): boolean =>
  quiet === false || (quiet === 'edu' && DURING_EDU.includes(kind));

/** Klaxon des voitures qui attendent au passage à niveau, ou de celles du wagon qui répondent. */
export type HornVoice = 'crossing' | 'wagon';

/**
 * Ce que joue un temps de l'événement : un cri du wagon, un klaxon, un petit saut du wagon, un
 * jet de la citerne, des ballons qui s'envolent, les voyageurs du quai qui sautent de joie.
 */
export type WagonCue =
  | { readonly type: 'cry'; readonly sound: 'moo' | 'baa' }
  | { readonly type: 'horn'; readonly voice: HornVoice }
  | { readonly type: 'hop' }
  | { readonly type: 'spray'; readonly seconds: number }
  | { readonly type: 'balloons'; readonly count: number }
  | { readonly type: 'cheer' };

export interface WagonBeat {
  readonly kind: EventWagon;
  /** Véhicule du convoi qui joue (0 = la loco) : un wagon de ce type (le premier pour l'appel). */
  readonly vehicle: number;
  /** Ce qui a déclenché l'événement (indice du passage à niveau, de la gare), sinon −1. */
  readonly target: number;
  readonly cue: WagonCue;
}

/**
 * Recharge de chaque type (s), tirée entre ces bornes à chaque événement et comptée après la
 * dernière réponse (bétail raccourci de 12-18 s à 4-6 s, 18 novembre 2026). Citerne : elle
 * arrose « toutes les 30 à 45 s environ » ; jouets : une fois par gare, la recharge ne fait
 * qu'éviter un doublon.
 */
export const WAGON_COOLDOWN: Readonly<Record<EventWagon, readonly [number, number]>> = {
  cattle: [4, 6],
  cars: [5, 5],
  tank: [30, 45],
  toys: [2, 2],
};

/** La citerne arrose pour la première fois ce temps après la composition du train (s). */
export const FIRST_WATERING = 10;
/** Durée d'un jet de la citerne (s). */
export const SPRAY_SECONDS = 3.5;
/** Ballons qui s'envolent de chaque wagon de jouets à l'arrêt en gare : les trois du wagon. */
export const TOY_BALLOONS = 3;

/**
 * La réponse des bêtes du wagon après l'appel de celle du pré (s) : le temps d'entendre l'appel
 * (le chœur ne refuse jamais les cris du wagon, `AnimalChorus.answer`).
 */
export const ANSWER_DELAY: readonly [number, number] = [1.3, 1.6];

const MOO: WagonCue = { type: 'cry', sound: 'moo' };
const BAA: WagonCue = { type: 'cry', sound: 'baa' };
const HOP: WagonCue = { type: 'hop' };

/**
 * Écart entre les réponses de deux wagons du même type (s), de l'avant vers l'arrière (tous
 * répondent, 18 novembre 2026). Bétail : l'écart entre « Meuh » et « Bêê », le rythme reste
 * régulier ; porte-voitures : la durée d'un klaxon et un souffle.
 */
export const WAGON_WAVE: Readonly<Record<EventWagon, number>> = {
  cattle: 0.55,
  cars: 0.6,
  tank: 0.5,
  toys: 0.5,
};

interface Step {
  readonly at: number;
  readonly cue: WagonCue;
}

/**
 * Les temps de chaque scène, à partir de son début (s) : l'appel est joué une fois (par le
 * premier wagon du type), la réponse par chaque wagon du type, à tour de rôle.
 */
const SCRIPTS: Readonly<Record<WagonScene, { call: readonly Step[]; answer: readonly Step[] }>> = {
  cattle: {
    call: [],
    answer: [
      { at: 0, cue: MOO },
      { at: 0, cue: HOP },
      { at: 0.55, cue: BAA },
      { at: 0.55, cue: HOP },
    ],
  },
  cars: {
    call: [{ at: 0, cue: { type: 'horn', voice: 'crossing' } }],
    answer: [
      { at: 0.8, cue: { type: 'horn', voice: 'wagon' } },
      { at: 0.8, cue: HOP },
    ],
  },
  tank: { call: [], answer: [{ at: 0, cue: { type: 'spray', seconds: SPRAY_SECONDS } }] },
  toys: {
    call: [{ at: 0.4, cue: { type: 'cheer' } }],
    answer: [
      { at: 0, cue: { type: 'balloons', count: TOY_BALLOONS } },
      { at: 0, cue: HOP },
    ],
  },
  toysPass: { call: [{ at: 0, cue: { type: 'balloons', count: 1 } }], answer: [] },
};

interface Pending {
  readonly at: number;
  readonly beat: WagonBeat;
}

const zero = (): Record<EventWagon, number> => ({ cattle: 0, cars: 0, tank: 0, toys: 0 });

/**
 * Événements de wagons, logique pure (addendum 0.3 §8 et §9) : un événement par type de wagon,
 * auquel répondent tous les wagons de ce type, à tour de rôle ; une recharge par type ; rien au
 * calme (cinématique de surprise, fin de session) ni pendant un moment d'éveil, sauf les ballons
 * de la gare. Aucune action demandée, aucun échec. Tirages dans `rng` (sous-flux `wagons`).
 */
export class WagonEvents {
  /** Les véhicules de chaque type, de l'avant vers l'arrière (0 = la loco). */
  private readonly wagons = new Map<EventWagon, number[]>();
  private readonly cooldown = zero();
  private readonly played: Record<WagonScene, number> = { ...zero(), toysPass: 0 };
  private pending: Pending[] = [];
  private readonly due: WagonBeat[] = [];
  private now = 0;
  private quiet: Quiet = false;
  private hops = 0;

  constructor(private readonly rng: Rng) {}

  /** La composition du train (sans la loco) ; ce qui attendait est oublié. */
  setTrain(kinds: readonly WagonKind[]): void {
    this.wagons.clear();
    kinds.forEach((kind, i) => {
      if (!isEventWagon(kind)) return;
      const list = this.wagons.get(kind);
      if (list) list.push(i + 1);
      else this.wagons.set(kind, [i + 1]);
    });
    this.pending = [];
    this.cooldown.tank = Math.max(this.cooldown.tank, FIRST_WATERING);
  }

  /** Le train a-t-il un wagon de ce type ? */
  has(kind: EventWagon): boolean {
    return this.wagons.has(kind);
  }

  /** Le véhicule du premier wagon de ce type (0 = la loco), s'il y en a un. */
  vehicle(kind: EventWagon): number | undefined {
    return this.wagons.get(kind)?.[0];
  }

  /** Un événement de ce type peut-il partir maintenant ? */
  ready(kind: EventWagon): boolean {
    return this.has(kind) && plays(kind, this.quiet) && this.cooldown[kind] <= 0;
  }

  /** Lance cette scène ; faux si elle ne peut pas partir (pas de wagon, recharge, calme). */
  trigger(scene: WagonScene, target = -1): boolean {
    const kind = SCENE_KIND[scene];
    const vehicles = this.wagons.get(kind);
    if (!vehicles || !this.ready(kind)) return false;
    const [min, max] = WAGON_COOLDOWN[kind];
    const rest = this.rng.range(min, max);
    const start = this.now + (kind === 'cattle' ? this.rng.range(...ANSWER_DELAY) : 0);
    const { call, answer } = SCRIPTS[scene];
    let end = this.schedule(call, start, { kind, vehicle: vehicles[0]!, target });
    vehicles.forEach((vehicle, rank) => {
      const from = start + rank * WAGON_WAVE[kind];
      end = Math.max(end, this.schedule(answer, from, { kind, vehicle, target }));
    });
    this.cooldown[kind] = end - this.now + rest;
    this.played[scene]++;
    return true;
  }

  /** Met en attente les temps de `steps` à partir de `from` ; rend l'instant du dernier. */
  private schedule(steps: readonly Step[], from: number, who: Omit<WagonBeat, 'cue'>): number {
    let end = from;
    for (const { at, cue } of steps) {
      this.pending.push({ at: from + at, beat: { ...who, cue } });
      end = Math.max(end, from + at);
    }
    return end;
  }

  /**
   * Un pas logique : les temps échus (tableau réutilisé). Ce qui attendait d'un type qui ne joue
   * pas au calme du moment est annulé.
   */
  update(dt: number, quiet: Quiet): readonly WagonBeat[] {
    this.now += dt;
    this.quiet = quiet;
    for (const kind of EVENT_WAGONS) this.cooldown[kind] = Math.max(0, this.cooldown[kind] - dt);
    this.due.length = 0;
    if (this.pending.length === 0) return this.due;
    let kept = 0;
    for (const p of this.pending) {
      if (!plays(p.beat.kind, quiet)) continue;
      if (p.at <= this.now) {
        this.due.push(p.beat);
        if (p.beat.cue.type === 'hop') this.hops++;
      } else {
        this.pending[kept++] = p;
      }
    }
    this.pending.length = kept;
    return this.due;
  }

  /** e2e : événements lancés par scène, sauts du wagon joués. */
  stats(): Record<string, number> {
    const p = this.played;
    return {
      wagonCattle: p.cattle,
      wagonCars: p.cars,
      wagonTank: p.tank,
      wagonToys: p.toys,
      wagonToysPass: p.toysPass,
      wagonHops: this.hops,
    };
  }
}
