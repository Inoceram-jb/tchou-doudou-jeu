import type { Material, PerspectiveCamera } from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Rng } from '../core/Rng';
import type { AgentReaction } from '../life/AgentCrowd';
import { DolphinVisits } from '../life/dolphinVisits';
import { EventStage, type StageEvent } from '../life/EventStage';
import { isSantaSeason, SantaNights } from '../life/santa';
import {
  SpontaneousEvents,
  type EventContext,
  type EventType,
  type ForcedEvent,
} from '../life/SpontaneousEvents';
import { StarShower } from '../life/StarShower';
import type { DayNightCycle } from '../sky/DayNightCycle';
import type { VehiclePose } from '../train/Consist';
import type { Priority } from '../voice/VoiceService';
import type { LineKey } from '../voice/voiceLines';
import type { BiomeId } from './biomeIds';
import type { Encounter } from './encounters';
import type { Course } from './featureCourses';
import type { WorldScenery } from './WorldScenery';
import { WorldWagons, type WorldWagonsHost } from './WorldWagons';

/** Ce que les événements (et ceux des wagons) lisent du monde, et ce qu'ils font dire ou crier. */
export interface WorldEventsHost extends WorldWagonsHost {
  readonly origin: FloatingOrigin;
  readonly camera: PerspectiveCamera;
  readonly cycle: DayNightCycle;
  /** Pièces spéciales et relief (passages à niveau devant le train), et le décor des wagons. */
  readonly scenery: Pick<WorldScenery, 'featureView' | 'field'> & WorldWagonsHost['scenery'];
  readonly ground: (x: number, z: number) => number;
  locoPose(): VehiclePose;
  /** Biome sous l'avant du train. */
  biome(): BiomeId;
  say(key: LineKey, priority?: Priority): void;
  /** Les grelots du traîneau du Père Noël. */
  sleighBells(): void;
  /** Un événement vient d'être mis en scène devant le train (autocollants). */
  encounter(e: Encounter): void;
}

/** La Lune est levée (opacité) : le Père Noël peut passer devant. */
const MOON_UP = 0.99;

/**
 * Événements spontanés (GDD §6.3) et leur mise en scène : tirage (sous-flux `events`), ceux du
 * copilote (sous-flux `copilot` : ils ne décalent pas les spontanés), `?event=`, la vache
 * sur la voie qui arrête le train, et ceux des wagons (addendum 0.3 §8, sous-flux `wagons`).
 * Le Père Noël (0.8.1) : ses nuits (sous-flux `santa`), pendant la période de Noël.
 */
export class WorldEvents {
  readonly stage: EventStage;
  private readonly wagons: WorldWagons;
  private readonly events: SpontaneousEvents;
  private readonly copilotEvents: SpontaneousEvents;
  /** `?event=` : dans `in` s ; tiré une fois, il attend d'avoir sa place (`startForced`). */
  private forced: { type: ForcedEvent; in: number; event: StageEvent | null } | null = null;
  private readonly santa: SantaNights;
  /** Passages du Père Noël depuis le début (debug, e2e). */
  private santaFlights = 0;
  /** La date de l'appareil, lue au début de chaque nuit du jeu. */
  private readonly santaSeason = (): boolean => isSantaSeason(new Date());
  /** Les dauphins à chaque visite de la mer (sous-flux `dolphinVisits`). */
  private readonly visits = new DolphinVisits();
  private readonly visitEvents: SpontaneousEvents;
  private readonly shower: StarShower;
  private readonly launchStar = (side: 1 | -1): boolean =>
    this.start({ type: 'shootingStar', side });

  constructor(
    rng: Rng,
    wood: Material,
    private readonly host: WorldEventsHost,
  ) {
    this.events = new SpontaneousEvents(rng.fork('events'));
    this.copilotEvents = new SpontaneousEvents(rng.fork('copilot'));
    this.visitEvents = new SpontaneousEvents(rng.fork('dolphinVisits'));
    this.shower = new StarShower(rng.fork('starShower'));
    this.santa = new SantaNights(rng.fork('santa'));
    const { path } = host;
    this.stage = new EventStage(
      wood,
      {
        origin: host.origin,
        path,
        camera: host.camera,
        loco: () => host.locoPose(),
        ground: host.ground,
        isWater: (x, z) => host.scenery.field.isWater(x, z),
        crowd: host.crowd,
        crossingAhead: () => this.crossingAhead(),
        seaBridgeAhead: () => this.seaBridgeAhead(),
        featureAt: (s) => path.segments[path.indexAt(s)]?.feature !== undefined,
        biome: () => host.biome(),
      },
      {
        say: (key, priority) => host.say(key, priority),
        animal: (sound) => host.animal(sound),
        bells: () => host.sleighBells(),
        seen: (event) => host.encounter({ kind: 'event', event }),
      },
    );
    this.wagons = new WorldWagons(rng, host);
  }

  /**
   * Coup de sifflet de la loco : la vache sur la voie s'en va, les agents à portée réagissent
   * (GDD §6.2) et le wagon bétail répond aux bêtes qui ont crié.
   */
  whistle(loco: VehiclePose): AgentReaction[] {
    this.stage.whistle();
    const reactions = this.host.crowd.whistle(loco.x, loco.z, loco.heading);
    this.wagons.heard(reactions);
    return reactions;
  }

  /** Debug (`?event=`) : déclencher cet événement dans `delay` secondes (le Père Noël : à toute date). */
  force(type: ForcedEvent, delay: number): void {
    this.forced = { type, in: delay, event: null };
  }

  /** Événement lancé par le copilote ; faux s'il n'a pas sa place maintenant. */
  startCopilot(type: EventType): boolean {
    return this.start(this.copilotEvents.make(type));
  }

  /** La Lune dit bonne nuit (clic du copilote) : 3 à 5 étoiles filantes, l'une après l'autre. */
  starShower(): void {
    this.shower.start();
  }

  /** Debug et e2e : vache sur la voie, objets volants, troupeau, étoiles lancées par la Lune. */
  stats(): Record<string, number> {
    const { stage } = this;
    const bridge = this.seaBridgeAhead();
    return {
      // En mer, distance au prochain pont du chemin (m, −1 sans pont) : quand les dauphins
      // peuvent venir (`DOLPHINS_AHEAD`).
      inSea: this.host.biome() === 'sea' ? 1 : 0,
      seaBridgeAhead: bridge ? Math.round(bridge.startS - this.host.train().frontS) : -1,
      cowOnTrack: stage.cow ? 1 : 0,
      flyers: stage.flyerCount,
      herd: stage.herdActive ? 1 : 0,
      dolphins: stage.dolphins.count,
      dolphinJumps: stage.dolphins.jumps,
      dolphinLeaps: stage.dolphins.leaps,
      dolphinsAground: stage.dolphins.aground,
      showerStars: this.shower.launched,
      santa: stage.santaActive ? 1 : 0,
      santaFlights: this.santaFlights,
      ...this.wagons.stats(),
    };
  }

  /** Pas logique : tirage, mise en scène, vache qui arrête le train. */
  update(dt: number): void {
    this.shower.update(dt, this.launchStar);
    const train = this.host.train();
    const speed = train.speedController.speed;
    const crossing = this.crossingAhead();
    const bridge = this.seaBridgeAhead();
    const ctx: EventContext = {
      biome: this.host.biome(),
      night: this.host.cycle.nightness > 0.5,
      crossingAhead: crossing ? crossing.startS - train.frontS : null,
      seaBridgeAhead: bridge ? bridge.startS - train.frontS : null,
      speed,
    };
    const event = this.events.update(dt, ctx);
    if (event) this.start(event);
    if (this.visits.update(ctx)) this.start(this.visitEvents.make('dolphins'));
    this.updateSanta(dt, ctx.night);
    this.startForced(dt);
    this.stage.update(dt, train.frontS, train.tailS, speed);
    this.host.scenery.crossingCars.hide(this.stage.convoyCrossing);
    this.wagons.fixedUpdate(dt);
    const cow = this.stage.cow;
    if (cow)
      train.governor.set('vache', { forward: cow.speedLimit(train.frontS), backward: Infinity });
    else train.governor.clear('vache');
  }

  /**
   * Le Père Noël de cette nuit, s'il doit passer : quand la Lune est levée, hors cinématique,
   * moment d'éveil et fin de session ; la scène attend aussi qu'elle soit à l'écran.
   */
  private updateSanta(dt: number, night: boolean): void {
    const flight = this.santa.update(dt, night, this.santaSeason);
    if (!flight || this.host.cycle.lastSky.moon < MOON_UP || this.host.quiet()) return;
    if (this.start(flight)) this.santa.came();
  }

  /** `?event=` (debug) : passé son délai, l'événement attend d'avoir sa place, puis il vient. */
  private startForced(dt: number): void {
    const forced = this.forced;
    if (!forced) return;
    forced.in -= dt;
    if (forced.in > 0) return;
    forced.event ??= forced.type === 'santa' ? this.santa.flight() : this.events.make(forced.type);
    if (this.start(forced.event)) this.forced = null;
  }

  /**
   * Met l'événement en scène ; s'il a sa place, le train le rencontre. Le Père Noël, lui, ne
   * se gagne pas en autocollant.
   */
  private start(event: StageEvent): boolean {
    if (!this.stage.start(event)) return false;
    // Les dauphins arrivent cachés : ils se font voir à leur premier saut (`seen`).
    if (event.type === 'santa') this.santaFlights++;
    else if (event.type === 'dolphins') this.visits.came();
    else this.host.encounter({ kind: 'event', event: event.type });
    return true;
  }

  /** Prochain passage à niveau devant le train (avec le tracé de sa route). */
  private crossingAhead(): { startS: number; length: number; road: Course | null } | null {
    const { featureView, field } = this.host.scenery;
    const next = featureView.nextAhead(this.host.train().frontS);
    if (next?.feature !== 'crossing') return null;
    const road = field.coursesOf(next).find((c) => c.kind === 'road') ?? null;
    return { startS: next.startS, length: next.length, road };
  }

  /**
   * Prochain pont de mer devant le train (le premier d'une suite raboutée), sur le chemin : pas
   * sur une branche d'aiguillage encore à choisir (le banc s'y posait, au bout de la voie).
   */
  private seaBridgeAhead(): { startS: number; length: number } | null {
    const next = this.host.scenery.featureView.nextAhead(this.host.train().frontS);
    if (next?.feature !== 'seaBridge' || next.startS >= this.host.path.endS) return null;
    return { startS: next.startS, length: next.length };
  }
}
