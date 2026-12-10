import type { Material, Vector3 } from 'three';
import type { FireworkSpot } from '../sky/cityFireworks';
import type { Rng } from '../core/Rng';
import { toyMaterials } from '../models/toyMaterials';
import type { Segment } from '../track/segments';
import { StationView } from '../world/StationView';
import { BalloonMoment } from './BalloonMoment';
import { canCountIn } from './challenges';
import { ColorMoment } from './ColorMoment';
import { CountMoment } from './CountMoment';
import { EduDirector, type MomentKind } from './EduDirector';
import { EduParty } from './EduParty';
import type { EduOutputs, EduWorld } from './eduPorts';
import { EduStage } from './EduStage';
import { EduStations } from './EduStations';
import type { LetterAlbum } from './LetterAlbum';
import { MilestoneMarkers } from './MilestoneMarkers';

export type { EduOutputs, EduSound, EduWorld } from './eduPorts';

/** Après un moment lancé par le copilote, le directeur attend au moins … s de trajet. */
const COPILOT_POSTPONE = 40;

/**
 * L'éveil (GDD §10, jalon M5) : gares, bornes 1 → 10, ballons-lettres, défis « Combien ? » et
 * « Où est… ? », menés par `EduDirector`. Logique pure dans les modules `edu/` et
 * `world/Station` ; chaque moment a son module (`BalloonMoment`, `CountMoment`,
 * `ColorMoment`), les gares `EduStations`, les bornes `MilestoneMarkers`, la fête `EduParty`.
 * Ici, la coordination : quel moment lancer, et quand.
 */
export class EduSystem {
  readonly stage: EduStage;
  readonly stations: StationView;
  private readonly director: EduDirector;
  private readonly milestones: MilestoneMarkers;
  /** La vie des gares ; les wagons y lisent arrêts et passages (`news`, addendum 0.3 §9). */
  readonly visits: EduStations;
  private readonly balloon: BalloonMoment;
  private readonly count: CountMoment;
  private readonly color: ColorMoment;
  private readonly celebration: EduParty;
  private forced: { kind: MomentKind; in: number } | null = null;
  private momentCount = 0;

  constructor(
    material: Material,
    private readonly world: EduWorld,
    out: EduOutputs,
    rng: Rng,
    album: () => LetterAlbum,
    private readonly playerName: () => string,
    startS: number,
  ) {
    this.stage = new EduStage(material, world.origin, rng.fork('fx'));
    this.stations = new StationView(material, world.origin, toyMaterials().dressedWood);
    this.visits = new EduStations(world, out, rng, album, playerName, this.stations);
    this.director = new EduDirector(rng.fork('director'));
    this.milestones = new MilestoneMarkers(world, out, this.stage, startS);
    this.celebration = new EduParty(world, out, this.stage);
    this.balloon = new BalloonMoment(world, out, this.stage, rng, album);
    this.count = new CountMoment(world, out, this.stage, rng, () => this.momentCount);
    this.color = new ColorMoment(world, out, this.stage, rng.fork('color'));
  }

  /**
   * Debug et e2e : gares, bornes, moments d'éveil lancés, ballon, instance du décor que le défi
   * « Où est… ? » fait chercher (-1 sinon), début du quai de la prochaine gare devant (ou de
   * celle où l'on est, -1 sinon), confettis en vol et lancés depuis le début.
   */
  stats(front: number): Record<string, number> {
    return {
      stations: this.visits.count,
      milestones: this.stage.liveMilestones,
      eduMoments: this.momentCount,
      balloonS: this.balloon.s,
      colorTarget: this.color.target?.id ?? -1,
      stationAheadS: this.visits.aheadS(front),
      confetti: this.stage.confetti.liveCount,
      confettiSpawned: this.stage.confetti.spawnedCount,
    };
  }

  /** Le prénom a changé (menu parent) : frontons des gares au prénom. */
  renamed(): void {
    this.stations.rename(this.playerName());
  }

  /**
   * Le copilote peut-il lancer ce moment maintenant ? Jamais par-dessus un autre moment, une
   * gare, une vache ou un aiguillage ; « Combien ? » seulement là où il y a des animaux à
   * compter, et de jour.
   */
  canRequest(kind: MomentKind): boolean {
    if (this.busy) return false;
    if (kind === 'count') return canCountIn(this.world.biome()) && !this.world.night();
    return true;
  }

  /** Le copilote lance ce moment (GDD §11) ; faux s'il n'a pas sa place ici. */
  request(kind: MomentKind): boolean {
    if (!this.canRequest(kind)) return false;
    const started =
      kind === 'balloon'
        ? this.balloon.start()
        : kind === 'count'
          ? this.count.start()
          : this.color.start();
    if (!started) return false;
    this.momentCount++;
    this.director.postpone(COPILOT_POSTPONE);
    return true;
  }

  /** Fin de session : plus de nouveau moment d'éveil pendant `seconds`. */
  quiet(seconds: number): void {
    this.director.postpone(seconds);
  }

  /** Feux d'artifice de la ville (surprise) : bouquets loin devant, échelonnés. */
  fireworks(spots: readonly FireworkSpot[]): void {
    this.celebration.fireworks(spots);
  }

  /** Fête du copilote : feux d'artifice la nuit, confettis le jour, devant le train. */
  party(night: boolean): void {
    this.celebration.party(night);
  }

  /** Debug (`?edu=`) : lancer ce moment dans `delay` secondes. */
  force(kind: MomentKind, delay = 3): void {
    this.forced = { kind, in: delay };
  }

  // ——— Voie ————————————————————————————————————————————————————————————————

  /** Segment ajouté au chemin suivi, à l'abscisse `start`. */
  onSegmentAdded(seg: Segment, start: number): void {
    this.milestones.addSegment(seg, start);
    this.visits.add(seg, start);
  }

  onSegmentRemoved(seg: Segment): void {
    this.visits.remove(seg);
    this.milestones.prune(this.world.path.startS);
  }

  /** Fin de session : la voie est coupée en `s` et finit `length` m plus loin, à la remise. */
  onTrackCut(s: number, length: number): void {
    this.milestones.cut(s, length);
  }

  /** Pointe d'un aiguillage en `s` : pas de borne autour. */
  onJunction(s: number): void {
    this.milestones.block(s, s + 40);
  }

  // ——— Logique (pas fixe) ——————————————————————————————————————————————————

  fixedUpdate(dt: number): void {
    const train = this.world.train();
    const front = train.frontS;
    const speed = train.speedController.speed;
    this.visits.update(dt, front, speed, train.speedController.notch);
    this.milestones.pass(front);
    this.balloon.update(front);
    this.count.update(dt, front);
    this.color.update(dt, front);
    this.updateDirector(dt, speed);
  }

  /** Coup de sifflet : le défi « Où est… ? » est-il gagné ? */
  whistle(): void {
    this.color.whistle();
  }

  render(dt: number): void {
    this.celebration.update(dt);
    this.stage.update(dt);
    this.stations.update(dt);
  }

  onOriginShift(dx: number, dz: number): void {
    this.stage.onOriginShift(dx, dz);
    this.stations.onOriginShift();
  }

  dispose(): void {
    this.count.clear();
    this.stage.dispose();
    this.stations.dispose();
  }

  /**
   * Vue de la gare où le train s'arrête (retour de recette : on doit voir les voyageurs monter) :
   * remplit `eye` et `look`, et dit si le moment de la gare dure.
   */
  stationView(eye: Vector3, look: Vector3): boolean {
    return this.visits.viewPose(eye, look);
  }

  // ——— Moments du directeur ———————————————————————————————————————————————

  private updateDirector(dt: number, speed: number): void {
    let kind: MomentKind | null = null;
    if (this.forced) {
      this.forced.in -= dt;
      if (this.forced.in <= 0) {
        kind = this.forced.kind;
        this.forced = null;
      }
    }
    kind ??= this.director.update(dt, {
      biome: this.world.biome(),
      busy: this.busy,
      moving: speed > 0.5,
    });
    if (!kind) return;
    // Un « Combien ? » impossible ici (la nuit, les animaux dorment) devient un ballon : sinon
    // il serait retenté sans fin et bloquerait les autres moments. De même un « Où est… ? »
    // sans place pour sa maison devant (rare : aiguillage tout proche, longue pièce spéciale).
    const started =
      kind === 'balloon'
        ? this.balloon.start()
        : kind === 'count'
          ? this.count.start() || this.balloon.start()
          : this.color.start() || this.balloon.start();
    if (started) this.momentCount++;
    else this.director.cancel();
  }

  /**
   * Un moment, une gare, une vache, un aiguillage… : pas de nouveau moment (ni d'averse qui
   * commence, addendum 0.3 §4).
   */
  get busy(): boolean {
    return (
      this.world.busy() ||
      this.balloon.active ||
      this.count.active ||
      this.color.active ||
      this.visits.busy
    );
  }
}
