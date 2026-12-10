import { Group, type Material, type Object3D } from 'three';
import type { AnimalSound } from './agentKinds';
import type { CowOnTrack } from './CowOnTrack';
import { BalloonEvent } from './events/BalloonEvent';
import { ConvoyEvent } from './events/ConvoyEvent';
import { CowEvent } from './events/CowEvent';
import { DolphinEvent } from './events/DolphinEvent';
import { HerdEvent } from './events/HerdEvent';
import { PlaneEvent } from './events/PlaneEvent';
import { SantaEvent } from './events/SantaEvent';
import { ShootingStarEvent } from './events/ShootingStarEvent';
import { StageBoings } from './events/StageBoings';
import { StageKit, type StageOutputs, type StageWorld } from './events/StageKit';
import type { SantaFlight } from './santa';
import type { SpontaneousEvent } from './SpontaneousEvents';
import type { LineKey } from '../voice/voiceLines';

export type { StageOutputs, StageWorld } from './events/StageKit';

/** Ce que la scène sait jouer : les événements spontanés, et le Père Noël (rare, sans biome). */
export type StageEvent = SpontaneousEvent | SantaFlight;

/**
 * Ce qu'a touché le copilote dans un événement : un objet (boing), un animal (son cri), ou une
 * réplique dite à la place du boing : le chiffre de la banderole de l'avion, le « Ho ! Ho !
 * Ho ! » du Père Noël.
 */
export type StageTouch =
  | { readonly kind: 'object' }
  | { readonly kind: 'animal'; readonly sound: AnimalSound }
  | { readonly kind: 'line'; readonly line: LineKey };

/**
 * Mise en scène des événements spontanés (GDD §6.3) : vache sur la voie, montgolfière,
 * troupeau, avion à banderole, cortège au passage à niveau, étoile filante, dauphins ; et le
 * Père Noël (0.8.1). Un fichier par événement dans `life/events/` ; ici, l'ordonnancement. La
 * logique de la vache est dans `CowOnTrack` (pure), celle des dauphins dans `dolphins` (pure).
 */
export class EventStage {
  readonly group = new Group();
  private readonly kit: StageKit;
  private readonly cowEvent: CowEvent;
  private readonly balloons: BalloonEvent;
  private readonly plane: PlaneEvent;
  private readonly herd: HerdEvent;
  private readonly convoy: ConvoyEvent;
  private readonly star: ShootingStarEvent;
  readonly dolphins: DolphinEvent;
  private readonly santa: SantaEvent;
  private readonly boings = new StageBoings();

  constructor(material: Material, world: StageWorld, out: StageOutputs) {
    this.group.name = 'events';
    this.kit = new StageKit(this.group, material, world, out);
    this.cowEvent = new CowEvent(this.kit);
    this.balloons = new BalloonEvent(this.kit);
    this.plane = new PlaneEvent(this.kit);
    this.herd = new HerdEvent(this.kit);
    this.convoy = new ConvoyEvent(this.kit);
    this.star = new ShootingStarEvent(this.kit);
    this.dolphins = new DolphinEvent(this.kit);
    this.santa = new SantaEvent(this.kit);
  }

  /** Vache sur la voie en cours (le monde en tire un plafond de vitesse). */
  get cow(): CowOnTrack | null {
    return this.cowEvent.cow;
  }

  /** Lance l'événement ; renvoie faux s'il n'a pas sa place maintenant. */
  start(event: StageEvent): boolean {
    switch (event.type) {
      case 'santa':
        return this.santa.start();
      case 'cowOnTrack':
        return this.cowEvent.start();
      case 'balloon':
        return this.balloons.start(event.side, event.color);
      case 'plane':
        return this.plane.start(event.side, event.number);
      case 'herd':
        return this.herd.start(event.side);
      case 'convoy':
        return this.convoy.start();
      case 'shootingStar':
        return this.star.start(event.side);
      case 'dolphins':
        return this.dolphins.start(event.side, event.seed);
    }
  }

  /**
   * Ce que le copilote peut toucher des événements en cours (0.4.1 B2) : montgolfières, avion,
   * voitures du cortège, vache sur la voie, dauphins, Père Noël. Pas l'étoile filante (trop
   * rapide).
   */
  touchables(): Object3D[] {
    const out: Object3D[] = [];
    this.balloons.collect(out);
    this.plane.collect(out);
    this.convoy.collect(out);
    this.cowEvent.collect(out);
    this.dolphins.collect(out);
    this.santa.collect(out);
    return out;
  }

  /** L'objet d'événement auquel appartient cette pièce (la banderole : l'avion), ou `null`. */
  rootOf(piece: Object3D): Object3D | null {
    let o: Object3D | null = piece;
    while (o && o.parent !== this.group) o = o.parent;
    return o;
  }

  /**
   * Le copilote touche une pièce (`instanceId` : quel dauphin) : elle fait boing ; la vache
   * meugle, les dauphins pépient, l'avion dit son chiffre, le Père Noël « Ho ! Ho ! Ho ! ».
   */
  touch(piece: Object3D, instanceId: number | undefined): StageTouch | null {
    const root = this.rootOf(piece);
    if (!root) return null;
    if (this.dolphins.owns(root)) {
      if (instanceId === undefined) return null;
      this.dolphins.poke(instanceId);
      return { kind: 'animal', sound: 'dolphin' };
    }
    this.boings.start(root);
    if (this.santa.owns(root)) return { kind: 'line', line: 'santaHoHoHo' };
    const line = this.plane.numberOf(root);
    if (line) return { kind: 'line', line };
    return this.cowEvent.owns(root) ? { kind: 'animal', sound: 'moo' } : { kind: 'object' };
  }

  /** e2e : les montgolfières en vol. */
  balloonMeshes(): Object3D[] {
    const out: Object3D[] = [];
    this.balloons.collect(out);
    return out;
  }

  /** e2e : le Père Noël, s'il traverse le ciel. */
  santaMeshes(): Object3D[] {
    const out: Object3D[] = [];
    this.santa.collect(out);
    return out;
  }

  /**
   * Coup de sifflet : la vache sort de la voie en trottinant (GDD §6.3), les dauphins sautent
   * (addendum 0.4), le Père Noël répond (0.8.1). Vrai si l'un d'eux a réagi.
   */
  whistle(): boolean {
    const cow = this.cowEvent.whistle();
    const dolphins = this.dolphins.whistle();
    const santa = this.santa.whistle();
    return cow || dolphins || santa;
  }

  /** `front`, `tail`, `speed` : le train (abscisses, vitesse). */
  update(dt: number, front: number, tail: number, speed: number): void {
    this.kit.speed = speed;
    this.cowEvent.update(dt, front, speed);
    this.balloons.update(dt);
    this.plane.update(dt);
    this.herd.update(dt);
    this.convoy.update(dt, tail);
    this.star.update(dt);
    this.dolphins.update(dt, this.kit.world.loco().centerS);
    this.santa.update(dt);
    this.boings.update(dt);
  }

  get busy(): boolean {
    return this.cow !== null || this.convoy.active;
  }

  /** Le passage à niveau qu'occupe le cortège (rang de la pièce), ou `null`. */
  get convoyCrossing(): number | null {
    return this.convoy.crossing;
  }

  /** Le Père Noël traverse le ciel (debug, e2e). */
  get santaActive(): boolean {
    return this.santa.active;
  }

  /** Un troupeau traverse (un seul à la fois). */
  get herdActive(): boolean {
    return this.herd.active;
  }

  /** Montgolfières en vol (debug, e2e). */
  get flyerCount(): number {
    return this.balloons.count;
  }

  dispose(): void {
    this.cowEvent.dispose();
    this.balloons.dispose();
    this.plane.dispose();
    this.convoy.dispose();
    this.star.dispose();
    this.dolphins.dispose();
    this.santa.dispose();
  }
}
