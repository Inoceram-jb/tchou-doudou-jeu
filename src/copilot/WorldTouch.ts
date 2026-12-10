import { Vector3, type Intersection, type Object3D, type PerspectiveCamera } from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Click } from '../input/MouseSource';
import type { AgentCrowd, LiveAgent } from '../life/AgentCrowd';
import type { AgentView } from '../life/AgentView';
import type { EventStage } from '../life/EventStage';
import { AGENT_INFO, type AnimalSound } from '../life/agentKinds';
import type { BaseColor } from '../models/palette';
import type { SkyBody } from '../sky/skyReactions';
import type { VehiclePose } from '../train/Consist';
import type { TrainView } from '../train/TrainView';
import type { DecorView } from '../world/DecorView';
import type { ChallengeObject, LineKey } from '../voice/voiceLines';
import { houseColor, isHouse, vocalName } from '../world/houseColors';
import { touchPoints, underCursor } from './touchZone';
import { WorldPicker, type Pickable } from './WorldPicker';

/** Clic du copilote : un animal vu comme une boule (m), et la marge devant lui (m). */
const TOUCH_ANIMAL_HEIGHT = 0.4;
const TOUCH_ANIMAL_RADIUS = 0.45;
const TOUCH_ANIMAL_CLEARANCE = 1.5;

/** Ce qu'a touché le clic du copilote (GDD §11) ; le jeu en tire sons et voix. */
export type TouchResult =
  | { readonly kind: 'animal'; readonly sound: AnimalSound | null }
  /** Bâtiment : son nom vocal (« la maison », « l'immeuble »…) et la couleur de ses murs. */
  | { readonly kind: 'house'; readonly name: ChallengeObject; readonly color: BaseColor | null }
  | { readonly kind: 'object' }
  /**
   * Une réplique dite à la place du boing : le chiffre de la banderole de l'avion (recette 0.8),
   * le « Ho ! Ho ! Ho ! » du Père Noël (0.8.1).
   */
  | { readonly kind: 'line'; readonly line: LineKey }
  | { readonly kind: 'train' }
  /** La Lune ou le Soleil ; `reacted` : faux s'il a réagi il y a moins de 10 s. */
  | { readonly kind: 'sky'; readonly body: SkyBody; readonly reacted: boolean };

type PickTarget =
  | { readonly kind: 'agent'; readonly live: LiveAgent }
  | { readonly kind: 'decor'; readonly id: number }
  | { readonly kind: 'train'; readonly vehicle: number }
  | { readonly kind: 'sky'; readonly body: SkyBody }
  /** Un objet d'événement (`root`) ; `instance` : quel dauphin du banc. */
  | { readonly kind: 'event'; readonly root: Object3D; readonly instance: number | undefined };

/**
 * Ce qu'un clic peut viser (e2e) : un animal, une maison, le train, une montgolfière, le Père
 * Noël, la Lune, le Soleil.
 */
export type ScreenTargetKind = 'animal' | 'house' | 'train' | 'balloon' | 'santa' | SkyBody;

/** La Lune et le Soleil, vus par le clic (`SkyView`). */
export interface SkyTouchable {
  bodies(): readonly Object3D[];
  bodyOf(object: Object3D): SkyBody | null;
  /** Vrai s'il réagit (clin d'œil, rire). */
  react(body: SkyBody): boolean;
  /** Direction (repère du monde) où l'on voit cet astre depuis la caméra. */
  direction(body: SkyBody, out: Vector3): Vector3;
}

/** Ce que le clic peut toucher, et ce qui arrête le rayon. */
export interface WorldTouchSource {
  readonly camera: PerspectiveCamera;
  readonly origin: FloatingOrigin;
  readonly crowd: AgentCrowd;
  readonly agentView: AgentView;
  readonly decorView: DecorView;
  /** Relief, voie, pièces spéciales, branches : ils cachent ce qui est derrière. */
  readonly occluders: readonly Object3D[];
  readonly sky: SkyTouchable;
  /** Ce qui passe : montgolfières, avion, cortège, vache sur la voie, dauphins (0.4.1 B2). */
  readonly events: Pick<
    EventStage,
    'touchables' | 'rootOf' | 'touch' | 'balloonMeshes' | 'santaMeshes'
  >;
  trainView(): TrainView;
  locoPose(): VehiclePose;
  /** La Lune a dit bonne nuit : des étoiles filantes, l'une après l'autre. */
  starShower(): void;
}

/**
 * Clic du copilote sur le monde : tout ce qui est sous le curseur réagit (l'animal crie, la
 * maison clignote et le jeu dit sa couleur, le train sautille, le reste fait boing ; un animal
 * endormi ne fait rien).
 */
export class WorldTouch {
  private readonly picker: WorldPicker<PickTarget>;
  private readonly touchXy: number[] = [];
  private readonly touchTargets: PickTarget[] = [];
  private readonly cameraAbs = new Vector3();
  private readonly tmp = new Vector3();

  constructor(private readonly src: WorldTouchSource) {
    this.picker = this.createPicker();
  }

  touch(click: Click): TouchResult[] {
    touchPoints(click, this.touchXy);
    this.picker.pickAll(this.src.camera, this.touchXy, this.touchTargets);
    this.addAnimalsUnderCursor(click);
    return this.touchTargets.map((target) => this.touchTarget(target));
  }

  /**
   * e2e : un point de l'écran (coordonnées normalisées) où un clic toucherait vraiment un
   * animal, une maison, le train, la Lune ou le Soleil (rien devant), ou `null`.
   */
  debugScreenTarget(
    kind: ScreenTargetKind,
    /** Le clic arrive-t-il au canvas en ce point (pas sous le HUD) ? */
    reachable: (x: number, y: number) => boolean = () => true,
  ): { x: number; y: number } | null {
    const { camera, origin } = this.src;
    const p = new Vector3();
    for (const c of this.candidates(kind)) {
      p.set(origin.toRenderX(c.x), c.y, origin.toRenderZ(c.z)).project(camera);
      if (p.z >= 1 || Math.abs(p.x) > 0.85 || Math.abs(p.y) > 0.85) continue;
      if (!reachable(p.x, p.y)) continue;
      if (this.isTarget(kind, this.picker.pick(camera, p.x, p.y))) return { x: p.x, y: p.y };
    }
    return null;
  }

  /** Points (absolus) à essayer pour viser ce genre d'objet. */
  private candidates(kind: ScreenTargetKind): { x: number; y: number; z: number }[] {
    const { camera, origin, crowd, decorView } = this.src;
    const out: { x: number; y: number; z: number }[] = [];
    if (kind === 'animal') {
      for (const live of crowd.agents()) {
        if (live.agent.pose.visible)
          out.push({ x: live.agent.pose.x, y: live.y + 0.7, z: live.agent.pose.z });
      }
    } else if (kind === 'house') {
      for (const d of decorView.instances()) {
        if (isHouse(d.kind)) out.push({ x: d.x, y: d.y + 2.2, z: d.z });
      }
    } else if (kind === 'train') {
      const loco = this.src.locoPose();
      out.push({ x: loco.x, y: loco.y + 1.4, z: loco.z });
    } else if (kind === 'balloon') {
      // Le milieu de l'enveloppe, 7 m au-dessus du pied du modèle (`createBalloon`).
      for (const b of this.src.events.balloonMeshes()) {
        const p = b.getWorldPosition(this.tmp);
        out.push({ x: p.x + origin.x, y: p.y + 7 * b.scale.y, z: p.z + origin.z });
      }
    } else if (kind === 'santa') {
      // L'origine du modèle est le Père Noël, au milieu du traîneau.
      for (const s of this.src.events.santaMeshes()) {
        const p = s.getWorldPosition(this.tmp);
        out.push({ x: p.x + origin.x, y: p.y, z: p.z + origin.z });
      }
    } else {
      // L'astre est « à l'infini » : tout point de sa direction tombe au même endroit de l'écran.
      const d = this.src.sky.direction(kind, this.tmp).multiplyScalar(100).add(camera.position);
      out.push({ x: d.x + origin.x, y: d.y, z: d.z + origin.z });
    }
    return out;
  }

  private isTarget(kind: ScreenTargetKind, hit: PickTarget | null): boolean {
    switch (kind) {
      case 'animal':
        return hit?.kind === 'agent';
      case 'train':
        return hit?.kind === 'train';
      case 'house':
        return hit?.kind === 'decor' && isHouse(this.src.decorView.info(hit.id)?.kind ?? 'fence');
      case 'balloon':
        return hit?.kind === 'event' && this.src.events.balloonMeshes().includes(hit.root);
      case 'santa':
        return hit?.kind === 'event' && this.src.events.santaMeshes().includes(hit.root);
      default:
        return hit?.kind === 'sky' && hit.body === kind;
    }
  }

  /**
   * Les animaux sous le curseur, si petits soient-ils (retour de recette M6 : difficiles à viser
   * avec les rayons seuls). Cachés derrière une colline ou une maison, ils ne comptent pas.
   */
  private addAnimalsUnderCursor(click: Click): void {
    const { camera, origin } = this.src;
    const tanHalf = Math.tan((camera.fov * Math.PI) / 360);
    for (const live of this.src.crowd.agents()) {
      const pose = live.agent.pose;
      if (!pose.visible) continue;
      const p = this.tmp.set(
        origin.toRenderX(pose.x),
        live.y + TOUCH_ANIMAL_HEIGHT,
        origin.toRenderZ(pose.z),
      );
      const distance = p.distanceTo(camera.position);
      p.project(camera);
      if (p.z >= 1) continue;
      const ry = TOUCH_ANIMAL_RADIUS / (distance * tanHalf);
      if (!underCursor(click, p.x, p.y, ry / camera.aspect, ry)) continue;
      if (this.touchTargets.some((t) => t.kind === 'agent' && t.live === live)) continue;
      if (this.picker.firstHitDistance(camera, p.x, p.y) < distance - TOUCH_ANIMAL_CLEARANCE) {
        continue;
      }
      this.touchTargets.push({ kind: 'agent', live });
    }
  }

  private touchTarget(target: PickTarget): TouchResult {
    const { camera, origin, decorView } = this.src;
    switch (target.kind) {
      case 'agent': {
        const a = target.live.agent;
        // Il réagit comme au sifflet, tourné vers la caméra.
        this.cameraAbs.set(origin.x, 0, origin.z).add(camera.position);
        const dx = this.cameraAbs.x - a.pose.x;
        const dz = this.cameraAbs.z - a.pose.z;
        const d = Math.hypot(dx, dz) || 1;
        const reacted = a.whistle(
          a.pose.x + dx / d,
          a.pose.z + dz / d,
          this.src.locoPose().heading,
        );
        return { kind: 'animal', sound: reacted ? (AGENT_INFO[a.kind].sound ?? null) : null };
      }
      case 'decor': {
        const info = decorView.info(target.id);
        const name = info ? vocalName(info.kind) : null;
        if (info && name) {
          decorView.poke(target.id, 'blink');
          // Repeint par le défi « Où est… ? » : c'est cette couleur que la voix dit.
          const color = decorView.repaintedColor(target.id) ?? houseColor(info.kind, info.tint);
          return { kind: 'house', name, color };
        }
        decorView.poke(target.id, 'boing');
        return { kind: 'object' };
      }
      case 'train':
        this.src.trainView().hop(target.vehicle);
        return { kind: 'train' };
      case 'sky': {
        const reacted = this.src.sky.react(target.body);
        if (reacted && target.body === 'moon') this.src.starShower();
        return { kind: 'sky', body: target.body, reacted };
      }
      case 'event':
        // Déjà parti (fin de l'événement entre le rayon et le clic) : comme un boing.
        return this.src.events.touch(target.root, target.instance) ?? { kind: 'object' };
    }
  }

  /** Couches du lancer de rayon : ce qu'on peut toucher, et ce qui arrête le rayon. */
  private createPicker(): WorldPicker<PickTarget> {
    const { agentView, decorView, occluders, sky, events } = this.src;
    const samePlace = (a: PickTarget, b: PickTarget): boolean => {
      if (a.kind === 'agent') return b.kind === 'agent' && a.live === b.live;
      if (a.kind === 'decor') return b.kind === 'decor' && a.id === b.id;
      if (a.kind === 'sky') return b.kind === 'sky' && a.body === b.body;
      if (a.kind === 'event') {
        return b.kind === 'event' && a.root === b.root && a.instance === b.instance;
      }
      return b.kind === 'train' && a.vehicle === b.vehicle;
    };
    const layers: Pickable<PickTarget>[] = [
      {
        objects: () => agentView.pickables(),
        resolve: (hit: Intersection) => {
          const live =
            hit.instanceId === undefined ? null : agentView.agentAt(hit.object, hit.instanceId);
          return live ? { kind: 'agent', live } : null;
        },
      },
      {
        objects: () => [decorView.mesh],
        resolve: (hit: Intersection) =>
          hit.batchId === undefined ? null : { kind: 'decor', id: hit.batchId },
      },
      {
        objects: () => [this.src.trainView().group],
        resolve: (hit: Intersection) => {
          const vehicle = this.src.trainView().vehicleOf(hit.object, hit.instanceId);
          return vehicle >= 0 ? { kind: 'train', vehicle } : null;
        },
      },
      {
        objects: () => events.touchables(),
        resolve: (hit: Intersection) => {
          const root = events.rootOf(hit.object);
          return root ? { kind: 'event', root, instance: hit.instanceId } : null;
        },
      },
      {
        objects: () => sky.bodies(),
        resolve: (hit: Intersection) => {
          const body = sky.bodyOf(hit.object);
          return body ? { kind: 'sky', body } : null;
        },
      },
      { objects: () => occluders, resolve: () => null },
    ];
    return new WorldPicker<PickTarget>(layers, samePlace);
  }
}
