import type { Vector3 } from 'three';
import type { Rng } from '../core/Rng';
import type { Segment } from '../track/segments';
import { letterLine, numberLine, passengersLine } from '../voice/voiceLines';
import type { StationNews, WagonStations } from '../wagons/toys';
import { planStation, StationVisit, type VisitEvent } from '../world/Station';
import type { StationView } from '../world/StationView';
import type { EduOutputs, EduWorld } from './eduPorts';
import type { LetterAlbum } from './LetterAlbum';

/** Ce que la vie des gares demande à leur vue. */
export type StationViewPort = Pick<
  StationView,
  'add' | 'remove' | 'board' | 'wave' | 'allAboard' | 'viewPose' | 'cheer'
>;

interface LiveStation {
  readonly seg: Segment;
  readonly visit: StationVisit;
  readonly letter: string;
  readonly named: boolean;
  /** Côté du quai : +1 à gauche de la voie, −1 à droite. */
  readonly side: 1 | -1;
}

/** Chef de gare, passagers : la gare annonce sa lettre à l'approche. */
const STATION_CHANCE_KEY = 'station';
/** Plafond du gouverneur pendant la montée des passagers. */
const HOLD = { forward: 0, backward: 0 } as const;
/** Le train se range le long des passagers : son allure (m/s), son freinage à l'arrivée (m/s²). */
const BERTH_SPEED = 7;
const BERTH_DECEL = 2.5;

/**
 * Les gares de l'éveil (GDD §10) : la visite est dans `world/Station` (pure), l'image dans
 * `StationView` ; ici, leur vie sur la voie : annonce, indice de freinage, rangement le long
 * des passagers, montée, départ. Les wagons en apprennent l'arrêt et le passage (`news`).
 */
export class EduStations implements WagonStations {
  /** Nouvelles du dernier pas pour les wagons (addendum 0.3 §9) : arrêt, passage sans arrêt. */
  readonly news: StationNews[] = [];
  private readonly live = new Map<Segment, LiveStation>();
  private ordinal = 0;
  private hint = false;
  private holding = false;
  private berthing = false;
  private readonly berthLimits = { forward: 0, backward: 0 };
  /** La gare du moment (ou de tout à l'heure, le temps que la caméra en revienne). */
  private focus: LiveStation | null = null;

  constructor(
    private readonly world: Pick<EduWorld, 'train'>,
    private readonly out: EduOutputs,
    private readonly rng: Rng,
    private readonly album: () => LetterAlbum,
    private readonly playerName: () => string,
    private readonly view: StationViewPort,
  ) {}

  get count(): number {
    return this.live.size;
  }

  /** Une gare annonce, retient ou range le train : pas de nouveau moment d'éveil. */
  get busy(): boolean {
    return this.hint || this.holding || this.berthing;
  }

  /** Début du quai de la prochaine gare devant (ou de celle où l'on est), -1 sinon. */
  aheadS(front: number): number {
    let best = -1;
    for (const st of this.live.values()) {
      const end = st.visit.s0 + st.visit.length + 30;
      if (end >= front && (best < 0 || st.visit.s0 < best)) best = st.visit.s0;
    }
    return best;
  }

  /** Segment ajouté au chemin suivi, à l'abscisse `start` : une gare s'il en porte une. */
  add(seg: Segment, start: number): void {
    if (seg.feature !== 'station') return;
    const plan = planStation(
      this.rng.fork(`${STATION_CHANCE_KEY}:${seg.index}:${Math.round(seg.startS)}`),
      this.ordinal++,
      this.album(),
      this.playerName(),
    );
    this.live.set(seg, {
      seg,
      visit: new StationVisit(start, seg.length, plan.passengers, plan.side),
      letter: plan.letter,
      named: plan.named,
      side: plan.side,
    });
    this.view.add(seg, plan, this.playerName());
  }

  /** Les voyageurs du quai sautent de joie (ballons du wagon de jouets), sous les acclamations. */
  cheer(seg: Segment): void {
    this.view.cheer(seg);
    this.out.sound('cheer');
  }

  remove(seg: Segment): void {
    if (this.focus?.seg === seg) this.focus = null;
    if (this.live.delete(seg)) this.view.remove(seg);
  }

  update(dt: number, front: number, speed: number, notch: number): void {
    this.news.length = 0;
    const train = this.world.train();
    const length = train.consist.totalLength;
    const doorsFrom = this.doorsFrom;
    let hint = false;
    let holding = false;
    let berth: number | null = null;
    for (const st of this.live.values()) {
      for (const e of st.visit.update(dt, front, speed, notch, length, doorsFrom)) {
        this.onVisit(st, e);
      }
      hint ||= st.visit.brakeHint;
      holding ||= st.visit.holding;
      berth ??= st.visit.berthTarget;
      if (st.visit.busy) this.focus = st;
    }
    if (hint !== this.hint) {
      this.hint = hint;
      this.out.brakeHint(hint);
    }
    const governor = train.governor;
    const wasBerthing = this.berthing;
    this.berthing = berth !== null;
    if (berth !== null) {
      this.driveBerth(berth - front);
    } else if (wasBerthing) {
      train.speedController.drive(null);
      train.speedController.forceNotch(0);
    }
    // Le train attend que tout le monde soit monté (moins de 9 s).
    if (holding) governor.set('gare', HOLD);
    else if (this.holding || (wasBerthing && berth === null)) governor.clear('gare');
    this.holding = holding;
  }

  /**
   * Vue de la gare où le train s'arrête (retour de recette : on doit voir les voyageurs monter) :
   * remplit `eye` et `look`, et dit si le moment de la gare dure.
   */
  viewPose(eye: Vector3, look: Vector3): boolean {
    const st = this.focus;
    if (!st || !this.view.viewPose(st.seg, eye, look)) return false;
    return st.visit.busy;
  }

  /** De l'avant du train au premier wagon (m) : les passagers y montent ; 0 pour une loco seule. */
  private get doorsFrom(): number {
    return this.world.train().consist.frontOffsets[1] ?? 0;
  }

  /**
   * Arrêté dans la zone mais pas le long des passagers : le train se range tout seul, le temps
   * que l'enfant voie la gare ; ce qu'il appuie alors ne change rien.
   */
  private driveBerth(room: number): void {
    const train = this.world.train();
    const ceiling = Math.sqrt(2 * BERTH_DECEL * Math.abs(room));
    train.speedController.forceNotch(0);
    train.speedController.drive(room > 0 ? BERTH_SPEED : -BERTH_SPEED);
    this.berthLimits.forward = room > 0 ? ceiling : 0;
    this.berthLimits.backward = room > 0 ? 0 : ceiling;
    train.governor.set('gare', this.berthLimits);
  }

  private onVisit(st: LiveStation, e: VisitEvent): void {
    switch (e.type) {
      case 'approach':
        // Prénom effacé depuis (menu parent) : plus de « La gare de ! », la lettre de la gare.
        if (st.named && this.playerName().trim() !== '') {
          this.out.sound('fanfare');
          this.out.say('stationName');
        } else {
          const line = letterLine(st.letter);
          if (line) this.out.say(line);
        }
        break;
      case 'board': {
        if (e.n === 1) this.news.push({ type: 'stop', seg: st.seg, side: st.side });
        const train = this.world.train();
        this.view.board(st.seg, e.n, train.frontS - this.doorsFrom, train.tailS);
        this.out.sound('ding');
        const line = numberLine(e.n);
        if (line) this.out.say(line, 'direct');
        break;
      }
      case 'counted': {
        const line = passengersLine(e.n);
        if (line) this.out.say(line, 'direct');
        break;
      }
      case 'allAboard':
        this.view.allAboard(st.seg);
        this.out.sound('stationWhistle');
        this.out.say('allAboard', 'direct');
        break;
      case 'depart':
        this.out.stationVisited();
        break;
      case 'wave':
        this.news.push({ type: 'pass', seg: st.seg, side: st.side });
        this.view.wave(st.seg);
        this.out.sound('wave');
        break;
    }
  }
}
