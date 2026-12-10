import {
  Mesh,
  type BufferGeometry,
  type Group,
  type Material,
  type MeshBasicMaterial,
  type PerspectiveCamera,
  type Texture,
} from 'three';
import type { FloatingOrigin } from '../../core/FloatingOrigin';
import type { TrackPath } from '../../track/TrackPath';
import type { VehiclePose } from '../../train/Consist';
import type { Priority } from '../../voice/VoiceService';
import type { LineKey } from '../../voice/voiceLines';
import type { BiomeId } from '../../world/biomeIds';
import type { Course } from '../../world/featureCourses';
import type { AgentCrowd } from '../AgentCrowd';
import type { AnimalSound } from '../agentKinds';
import type { EventType } from '../SpontaneousEvents';

/** Ce que la mise en scène lit du monde. */
export interface StageWorld {
  readonly origin: FloatingOrigin;
  readonly path: TrackPath;
  readonly camera: PerspectiveCamera;
  loco(): VehiclePose;
  ground(x: number, z: number): number;
  /** L'eau ou son bord mouillé (mer, lac, rivière) : le troupeau n'y passe pas (0.4.1 B4). */
  isWater(x: number, z: number): boolean;
  readonly crowd: AgentCrowd;
  /** Prochain passage à niveau devant : début, longueur et tracé de sa route. */
  crossingAhead(): { startS: number; length: number; road: Course | null } | null;
  /** Prochain pont de mer devant (raboutés compris) : début et longueur (addendum 0.4). */
  seaBridgeAhead(): { startS: number; length: number } | null;
  /** Le chemin a-t-il une pièce spéciale (pont, tunnel…) à cette abscisse ? */
  featureAt(s: number): boolean;
  /** Biome sous la loco (le troupeau : vaches à la campagne, chèvres en montagne). */
  biome(): BiomeId;
}

export interface StageOutputs {
  /** Réplique de l'événement ; `direct` par défaut, `low` : se tait si la voix est occupée. */
  say(key: LineKey, priority?: Priority): void;
  /** Le cri d'un animal de l'événement (la vache, les dauphins). */
  animal(sound: AnimalSound): void;
  /** Les grelots du traîneau du Père Noël. */
  bells(): void;
  /**
   * L'enfant a vu l'événement (rencontre, autocollant). Les autres le sont dès leur mise en
   * scène ; les dauphins, cachés tant qu'ils n'ont pas d'eau profonde, à leur premier saut.
   */
  seen(event: EventType): void;
}

/** Repère du train : position, avant (f) et droite (r) dans (x, z). */
export interface TrainFrame {
  readonly x: number;
  readonly z: number;
  readonly fx: number;
  readonly fz: number;
  readonly rx: number;
  readonly rz: number;
}

/**
 * Ce que partagent les événements mis en scène (`EventStage`) : leur groupe, le matériau
 * commun, le monde, les voix, et la vitesse du train à la dernière mise à jour.
 */
export class StageKit {
  /** Vitesse du train à la dernière mise à jour (les objets volants le suivent un peu). */
  speed = 0;

  constructor(
    readonly group: Group,
    readonly material: Material,
    readonly world: StageWorld,
    readonly out: StageOutputs,
  ) {}

  /** Repère du train : position, avant (f) et droite (r) dans (x, z). */
  frame(): TrainFrame {
    const loco = this.world.loco();
    const h = loco.heading;
    return {
      x: loco.x,
      z: loco.z,
      fx: Math.cos(h),
      fz: -Math.sin(h),
      rx: Math.sin(h),
      rz: Math.cos(h),
    };
  }

  /**
   * Fin d'un événement : ses géométries, matériaux et textures propres sont libérés aussitôt
   * (le matériau partagé et la texture `keep` restent). Sinon chaque événement laissait ses
   * tampons sur le GPU (fuite vue par le soak).
   */
  release(mesh: Mesh, keep?: Texture): void {
    this.group.remove(mesh);
    mesh.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      if (o.material === this.material) return;
      const material = o.material as MeshBasicMaterial;
      // La texture du chiffre de la banderole est propre à l'avion ; celle de l'étoile, partagée.
      if (material.map && material.map !== keep) material.map.dispose();
      material.dispose();
    });
  }

  /** Maillage au matériau commun, qui porte une ombre. */
  mesh(geometry: BufferGeometry): Mesh {
    const m = new Mesh(geometry, this.material);
    m.castShadow = true;
    return m;
  }
}
