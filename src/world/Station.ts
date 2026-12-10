import type { Rng } from '../core/Rng';
import type { LetterAlbum } from '../edu/LetterAlbum';

/** Ce qu'on voit et entend à une gare (GDD §5.8), tiré à sa création. */
export interface StationPlan {
  /** Grande lettre du fronton (« Gare D »). */
  readonly letter: string;
  /** Gare de {prénom} : le prénom en entier, des fanions, une fanfare. */
  readonly named: boolean;
  /** Passagers qui attendent (1 à 6). */
  readonly passengers: number;
  /** Côté du quai : +1 à gauche de la voie, −1 à droite. */
  readonly side: 1 | -1;
}

/**
 * La Gare de {prénom} est rare (≈ 1 sur 6) mais plus fréquente au début de la partie : chance
 * pour la 1re, la 2e, la 3e gare, puis pour les suivantes.
 */
const NAMED_CHANCE: readonly number[] = [0.5, 0.3, 0.22];
const NAMED_LATER = 1 / 6;

/**
 * Plan d'une gare : lettre tirée pour moitié parmi celles du prénom, pour moitié dans le reste
 * de l'alphabet ; gare au prénom (jamais sans prénom : addendum 0.9 §3.3) ; 1 à 6 passagers ;
 * côté du quai. `ordinal` : rang de la gare dans la session (0 = la première).
 */
export function planStation(
  rng: Rng,
  ordinal: number,
  album: LetterAlbum,
  name: string,
): StationPlan {
  // Tirée même sans prénom : les tirages suivants ne bougent pas.
  const named = rng.chance(NAMED_CHANCE[ordinal] ?? NAMED_LATER) && name.trim() !== '';
  const fromName = [...new Set(album.nameSlots)];
  const rest = album.restSlots;
  const pool = fromName.length === 0 || (rest.length > 0 && rng.chance(0.5)) ? rest : fromName;
  const letter = rng.pick(pool);
  const passengers = rng.int(1, 6);
  const side = rng.chance(0.5) ? 1 : -1;
  return { letter, named, passengers, side };
}

export type VisitEvent =
  /** La gare approche : le B du HUD pulse, la voix l'annonce. */
  | { readonly type: 'approach' }
  /** Le n-ième passager monte (chiffre géant, voix). */
  | { readonly type: 'board'; readonly n: number }
  /** « Trois passagers ! » */
  | { readonly type: 'counted'; readonly n: number }
  /** Le chef de gare siffle et agite son drapeau : « En voiture ! » */
  | { readonly type: 'allAboard' }
  /** Le train peut repartir (gare visitée). */
  | { readonly type: 'depart' }
  /** Passé sans s'arrêter : les passagers font coucou. */
  | { readonly type: 'wave' };

/** L'approche commence à … m du début du quai. */
export const APPROACH_METERS = 120;
/**
 * Zone d'arrêt, généreuse (GDD §5.8) : de 15 m avant le début du quai à 30 m après sa fin
 * (avant de la loco). Un enfant qui freine un peu tôt ou un peu tard est bien à la gare.
 */
export const STOP_ZONE: readonly [number, number] = [-15, 30];
/**
 * Montée : premier passager (la caméra a eu le temps d'arriver), écart entre deux, puis le
 * compte, le sifflet, le départ (s).
 */
const BOARD_START = 0.9;
const BOARD_GAP = 0.9;
const COUNT_DELAY = 0.8;
const ALL_ABOARD_DELAY = 1.3;
const DEPART_DELAY = 1.2;
const STOPPED_SPEED = 0.05;

/** Écart entre deux passagers sur le quai (m) et décalage de la file par rapport au milieu. */
const PASSENGER_GAP = 1.6;
const PASSENGER_SHIFT = -3;

/** Position d'un passager le long du quai (repère de la gare, 0 = milieu du quai). */
export function passengerX(i: number, count: number): number {
  return -((count - 1) * PASSENGER_GAP) / 2 + i * PASSENGER_GAP + PASSENGER_SHIFT;
}

/** Où attendent les gens, dans le repère de la gare (cf. `STATION_LAYOUT`). */
export const STATION_PEOPLE = {
  /** Passagers alignés sur le quai, tournés vers la voie (vus de face, par-dessus le train). */
  waitZ: -3.1,
  /** Bord du quai, d'où ils sautent dans le train. */
  edgeZ: -1.6,
  /** Là où le saut finit : dans le wagon. */
  hopZ: -0.7,
  masterX: 7.2,
  masterZ: -3.3,
} as const;

/**
 * Vue de la gare pendant la montée (retour de recette : on ne voyait pas les voyageurs monter),
 * dans le repère de la gare : de l'autre côté de la voie, assez haut pour voir par-dessus le
 * train les passagers de face, le chef de gare, et la grande lettre du fronton.
 */
export const STATION_VIEW = {
  eye: [3, 8.4, 11] as [number, number, number],
  look: [1, 1.9, -3] as [number, number, number],
  fov: 50,
  /** Temps pour y aller et en revenir (s). */
  seconds: 1,
} as const;

/**
 * Joie des passagers qui attendent, quand des ballons s'envolent du wagon de jouets (addendum
 * 0.3 §9) : durée (s), hauteur des sauts (m), sauts par seconde, retombée en fin de joie (s).
 */
export const CHEER = { seconds: 2.4, height: 0.45, rate: 2.6, settle: 0.3 } as const;

/** Hauteur du saut de joie du passager `i` quand il reste `left` secondes de joie (0 : au repos). */
export function cheerJump(left: number, i: number): number {
  if (left <= 0) return 0;
  const t = CHEER.seconds - left;
  const fade = Math.min(1, left / CHEER.settle);
  return CHEER.height * fade * Math.abs(Math.sin(Math.PI * (t * CHEER.rate + i * 0.37)));
}

/** « En voiture ! » : le chef de gare lève le bras et agite son drapeau pendant ce temps (s). */
export const FLAG_SECONDS = 2.2;
const FLAG_RAISE_SECONDS = 0.28;
const ARM_RAISED = 2.25;

const smooth = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/**
 * Rotations (autour de l'axe du regard du chef) du bras depuis l'épaule et du drapeau depuis la
 * main. `seconds` : depuis « En voiture ! » (0 ou `FLAG_SECONDS` = au repos). Le bras se lève
 * sur le côté et le drapeau reste penché vers l'extérieur : jamais à travers la tête.
 */
export function flagPose(seconds: number): { arm: number; flag: number } {
  const up =
    smooth(seconds / FLAG_RAISE_SECONDS) * smooth((FLAG_SECONDS - seconds) / FLAG_RAISE_SECONDS);
  const arm = -ARM_RAISED * up;
  // Le drapeau penche vers l'extérieur (au repos, à peine) et s'agite quand le bras est levé.
  const lean = 0.14 + up * (0.42 + 0.34 * Math.sin(seconds * 11));
  return { arm, flag: lean - arm };
}

/**
 * Abscisse de l'avant où le train présente ses wagons aux passagers (de `low` à `high`) : s'il y
 * est déjà, il ne bouge pas. `doorsFrom` : de l'avant au premier wagon (la loco ne les cache pas,
 * ils montent en wagon) ; 0 pour une loco seule. Plus courts que la file, les wagons se centrent.
 */
export function berthFront(
  front: number,
  trainLength: number,
  low: number,
  high: number,
  doorsFrom = 0,
): number {
  const margin = 1;
  const least = high + margin + doorsFrom;
  const most = low - margin + trainLength;
  if (least > most) return (low + high + trainLength + doorsFrom) / 2;
  return Math.min(most, Math.max(least, front));
}

/** Le train se range : tolérance d'arrivée (m), et s'il n'y arrive pas, on n'attend pas plus (s). */
const BERTH_TOLERANCE = 0.3;
const BERTH_MAX_SECONDS = 12;

type Phase = 'ahead' | 'approach' | 'berthing' | 'boarding' | 'passed' | 'done';

/**
 * Passage du train à une gare (GDD §5.8), logique pure. S'arrêter au cran ARRÊT dans une zone
 * de quai généreuse suffit : si le train ne longe pas les passagers, il se range tout seul, puis
 * ils montent un par un, la voix compte et le chef de gare siffle : « En voiture ! ». Le train
 * attend pendant la montée (moins de 9 s). Sans arrêt, les passagers font coucou ; on peut aussi
 * revenir en marche arrière et s'arrêter ensuite.
 */
export class StationVisit {
  private phase: Phase = 'ahead';
  private t = 0;
  private boardedCount = 0;
  private step = 0;
  private lastFront = Number.NEGATIVE_INFINITY;
  private target = 0;
  private berthTime = 0;

  constructor(
    readonly s0: number,
    readonly length: number,
    readonly passengers: number,
    /** Côté du quai : le repère de la gare est retourné de l'autre côté (cf. `StationView`). */
    private readonly side: 1 | -1 = 1,
  ) {}

  get done(): boolean {
    return this.phase === 'done';
  }

  /** Le train attend que tout le monde soit monté. */
  get holding(): boolean {
    return this.phase === 'boarding';
  }

  /** Le train se range ou attend : c'est le moment de la gare (vue spéciale). */
  get busy(): boolean {
    return this.phase === 'berthing' || this.phase === 'boarding';
  }

  /** Le train se range : abscisse de l'avant à atteindre, `null` sinon. */
  get berthTarget(): number | null {
    return this.phase === 'berthing' ? this.target : null;
  }

  /** Premier et dernier passagers, en abscisse sur la voie. */
  get passengerRange(): readonly [number, number] {
    const center = this.s0 + this.length / 2;
    const a = center + this.side * passengerX(0, this.passengers);
    const b = center + this.side * passengerX(this.passengers - 1, this.passengers);
    return a < b ? [a, b] : [b, a];
  }

  /** Passagers déjà montés. */
  get boarded(): number {
    return this.boardedCount;
  }

  /** Indice discret : le B du HUD pulse pendant l'approche. */
  get brakeHint(): boolean {
    return (
      this.phase === 'approach' &&
      this.lastFront >= this.s0 - APPROACH_METERS &&
      this.lastFront <= this.zoneEnd
    );
  }

  /**
   * `front` : abscisse de l'avant de la loco ; `speed` (m/s) et `notch` : le train ;
   * `trainLength` : sa longueur (m) ; `doorsFrom` : de son avant au premier wagon (m).
   */
  update(
    dt: number,
    front: number,
    speed: number,
    notch: number,
    trainLength: number,
    doorsFrom = 0,
  ): VisitEvent[] {
    this.lastFront = front;
    const events: VisitEvent[] = [];
    if (this.phase === 'ahead' && front >= this.s0 - APPROACH_METERS && front <= this.zoneEnd) {
      this.phase = 'approach';
      events.push({ type: 'approach' });
    }
    const inZone = front >= this.s0 + STOP_ZONE[0] && front <= this.zoneEnd;
    const stopped = Math.abs(speed) < STOPPED_SPEED && notch === 0;
    if ((this.phase === 'approach' || this.phase === 'passed') && inZone && stopped) {
      const [low, high] = this.passengerRange;
      this.target = berthFront(front, trainLength, low, high, doorsFrom);
      this.berthTime = 0;
      this.phase = 'berthing';
    }
    if (this.phase === 'berthing') {
      this.berthTime += dt;
      const arrived = Math.abs(this.target - front) <= BERTH_TOLERANCE;
      if (arrived || this.berthTime >= BERTH_MAX_SECONDS) {
        this.phase = 'boarding';
        this.t = 0;
        this.step = 0;
      }
    }
    if (this.phase === 'approach' && front > this.zoneEnd) {
      this.phase = 'passed';
      events.push({ type: 'wave' });
    }
    if (this.phase === 'boarding') this.board(dt, events);
    return events;
  }

  private get zoneEnd(): number {
    return this.s0 + this.length + STOP_ZONE[1];
  }

  /** Déroulé de la montée : passagers, compte, sifflet, départ. */
  private board(dt: number, events: VisitEvent[]): void {
    this.t += dt;
    const n = this.passengers;
    const lastBoard = BOARD_START + (n - 1) * BOARD_GAP;
    const counted = lastBoard + COUNT_DELAY;
    const allAboard = counted + ALL_ABOARD_DELAY;
    const depart = allAboard + DEPART_DELAY;
    while (this.boardedCount < n && this.t >= BOARD_START + this.boardedCount * BOARD_GAP) {
      this.boardedCount++;
      events.push({ type: 'board', n: this.boardedCount });
    }
    if (this.step === 0 && this.t >= counted) {
      this.step = 1;
      events.push({ type: 'counted', n });
    }
    if (this.step === 1 && this.t >= allAboard) {
      this.step = 2;
      events.push({ type: 'allAboard' });
    }
    if (this.step === 2 && this.t >= depart) {
      this.step = 3;
      this.phase = 'done';
      events.push({ type: 'depart' });
    }
  }
}
