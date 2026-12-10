import type { Rng } from '../core/Rng';
import type { AgentCrowd, AgentReaction } from '../life/AgentCrowd';
import { AGENT_INFO, type AnimalSound } from '../life/agentKinds';
import { newPose } from '../track/segments';
import type { TrackPath } from '../track/TrackPath';
import type { TrainConfig } from '../train/catalog';
import type { Train } from '../train/Train';
import type { TrainView } from '../train/TrainView';
import { beastsHeard, nearestBeast } from '../wagons/cattle';
import {
  SPRAY_SECONDS,
  WagonEvents,
  type EventWagon,
  type HornVoice,
  type Quiet,
  type WagonBeat,
} from '../wagons/WagonEvents';
import { WagonTank, type WagonTankHost } from './WagonTank';
import { WagonToys, type WagonToysHost } from './WagonToys';
import { vehicleCenterS } from './wagonPose';
import type { WorldScenery } from './WorldScenery';

/** Ce que les événements de wagons lisent du monde, et ce qu'ils font crier, sauter ou pousser. */
export interface WorldWagonsHost extends WagonTankHost, WagonToysHost {
  readonly path: TrackPath;
  readonly crowd: AgentCrowd;
  /** Voitures des passages à niveau, fleurs et jet de la citerne, ballons des jouets. */
  readonly scenery: Pick<WorldScenery, 'crossingCars'> &
    WagonTankHost['scenery'] &
    WagonToysHost['scenery'];
  train(): Train;
  /** La vue du train, recréée à chaque recomposition : toujours relue. */
  trainView(): Pick<TrainView, 'hop' | 'popBalloons'>;
  config(): TrainConfig;
  /** Rien de neuf (cinématique, fin de session) ; `'edu'` : moment d'éveil, gare comprise. */
  quiet(): Quiet;
  /** Un cri : de la bête du pré, ou du wagon (`wagon`, jamais refusé par le chœur). */
  animal(sound: AnimalSound, wagon?: boolean): void;
  horn(voice: HornVoice): void;
}

/** On cherche une bête près du wagon bétail toutes les… (s). */
const SCAN_SECONDS = 0.25;
/** Le wagon « passe » : à l'arrêt, il ne salue personne (m/s). */
const MIN_SPEED = 1;

/**
 * Les événements de wagons dans le monde (addendum 0.3 §8 et §9) : le wagon bétail répond aux
 * bêtes du pré (au passage et au sifflet), le porte-voitures aux voitures qui attendent au
 * passage à niveau, la citerne arrose par moments, le wagon de jouets lâche ses ballons en gare.
 * Les règles sont dans `WagonEvents` et `wagons/` (logique pure).
 */
export class WorldWagons {
  private readonly events: WagonEvents;
  private readonly tank: WagonTank;
  private readonly toys: WagonToys;
  private config: TrainConfig | null = null;
  private scan = 0;
  private readonly at = newPose();
  /** Dernier passage à niveau salué par le porte-voitures (rang de la pièce). */
  private greetedCrossing = -1;

  constructor(
    rng: Rng,
    private readonly host: WorldWagonsHost,
  ) {
    this.events = new WagonEvents(rng.fork('wagons'));
    this.tank = new WagonTank(host, rng.fork('flowers'), rng.fork('spray'));
    this.toys = new WagonToys(host);
  }

  fixedUpdate(dt: number): void {
    const config = this.host.config();
    if (config !== this.config) {
      this.config = config;
      this.events.setTrain(config.wagons.map((w) => w.kind));
      this.tank.stop();
    }
    const quiet = this.host.quiet();
    if (quiet) this.tank.stop();
    for (const beat of this.events.update(dt, quiet)) this.play(beat);
    this.tank.fixedUpdate(dt);
    // À chaque pas : la pièce ne fait que 8 m, les nouvelles des gares ne durent qu'un pas.
    this.watchCars();
    this.toys.watch(this.events);
    this.scan -= dt;
    if (this.scan > 0) return;
    this.scan = SCAN_SECONDS;
    this.watchCattle();
    this.watchTank();
  }

  /** Coup de sifflet : si une vache, un mouton ou une chèvre a crié, le wagon bétail répond. */
  heard(reactions: readonly AgentReaction[]): void {
    if (beastsHeard(reactions)) this.events.trigger('cattle');
  }

  stats(): Record<string, number> {
    return this.events.stats();
  }

  /** Le wagon bétail passe près d'une bête du pré : elle l'appelle, il lui répond. */
  private watchCattle(): void {
    if (!this.events.ready('cattle')) return;
    const train = this.host.train();
    if (Math.abs(train.speedController.speed) < MIN_SPEED) return;
    const s = this.wagonS('cattle', train);
    if (s === null) return;
    const { x, z } = this.host.path.sample(s, this.at);
    const beast = nearestBeast(this.host.crowd.agents(), x, z);
    if (!beast || !this.events.trigger('cattle')) return;
    beast.greet(x, z);
    const sound = AGENT_INFO[beast.kind].sound;
    if (sound) this.host.animal(sound);
  }

  /**
   * Le porte-voitures passe en avant sur un passage à niveau où des voitures attendent : elles
   * klaxonnent, il leur répond (une fois par passage). Sorti du passage, il est réarmé : après un
   * recul, le passage suivant en avant les fait se répondre encore (0.8.1) ; en reculant, rien.
   */
  private watchCars(): void {
    const train = this.host.train();
    const s = this.wagonS('cars', train);
    if (s === null) return;
    const { path } = this.host;
    const seg = path.segments[path.indexAt(s)];
    if (seg?.feature !== 'crossing') {
      this.greetedCrossing = -1;
      return;
    }
    if (seg.index === this.greetedCrossing || train.speedController.speed < 0) return;
    if (!this.events.ready('cars') || this.host.scenery.crossingCars.waitingAt(seg.index) === 0) {
      return;
    }
    if (this.events.trigger('cars', seg.index)) this.greetedCrossing = seg.index;
  }

  /** La citerne peut arroser tout le temps de son jet : elle commence (les autres suivent). */
  private watchTank(): void {
    const vehicle = this.events.vehicle('tank');
    if (vehicle === undefined || !this.events.ready('tank')) return;
    if (this.tank.canStart(vehicle, SPRAY_SECONDS)) this.events.trigger('tank');
  }

  /** Abscisse du centre du premier wagon de ce type, ou `null` sans ce wagon. */
  private wagonS(kind: EventWagon, train: Train): number | null {
    const vehicle = this.events.vehicle(kind);
    return vehicle === undefined ? null : vehicleCenterS(train, vehicle);
  }

  private play(beat: WagonBeat): void {
    const { cue } = beat;
    switch (cue.type) {
      case 'cry':
        this.host.animal(cue.sound, true);
        break;
      case 'hop':
        this.host.trainView().hop(beat.vehicle);
        break;
      case 'horn':
        this.host.horn(cue.voice);
        if (cue.voice === 'crossing') this.host.scenery.crossingCars.honk(beat.target);
        break;
      case 'spray':
        this.tank.start(beat.vehicle, cue.seconds);
        break;
      case 'balloons':
        this.toys.release(beat.vehicle, cue.count);
        break;
      case 'cheer':
        this.toys.cheer();
        break;
    }
  }
}
