import { Mesh, MeshBasicMaterial, Vector3, type BufferGeometry, type Object3D } from 'three';
import { createSantaSleigh } from '../../models/santaSleigh';
import { MOON_DIR, SKY_BODY_DISTANCE } from '../../sky/SkyView';
import { SANTA, santaAt, santaRoute, type SantaReach, type SantaRoute } from '../santa';
import type { StageKit } from './StageKit';

/**
 * Le jouet agrandi dans le ciel : l'attelage fait environ 65 m de long, à 230 m de la caméra,
 * le traîneau les deux tiers de la Lune (à 5, il se lisait mal en vue de poursuite).
 */
const SCALE = 6.5;
/**
 * La Lune doit être dans l'image (coordonnées normalisées) pour qu'il parte : en vue de
 * poursuite, elle est tout en haut, vers un coin.
 */
const MOON_FRAME_X = 0.9;
const MOON_FRAME_Y = 0.95;
/** La Lune vue de la caméra : azimut (sens de θ) et hauteur (rad). */
const MOON_YAW = Math.atan2(-MOON_DIR.z, MOON_DIR.x);
const MOON_PITCH = Math.asin(MOON_DIR.y);
const DEG = Math.PI / 180;

interface Flight {
  readonly route: SantaRoute;
  t: number;
  greeted: boolean;
  /** Secondes avant sa réponse au sifflet, ou `null`. */
  answer: number | null;
}

type SantaMesh = Mesh<BufferGeometry, MeshBasicMaterial>;

/**
 * Le Père Noël (addendum 0.8.1, B) : son traîneau traverse le ciel de nuit en passant devant
 * la Lune, en silhouette (un maillage, une draw call, gardé d'un passage à l'autre). Il part
 * quand la Lune est à l'écran, du bord opposé (`santaRoute`) ; grelots au départ, « Ho ! Ho !
 * Ho ! Joyeux Noël ! », puis il répond au sifflet. Comme la Lune, il suit la caméra : il est
 * « à l'infini ».
 */
export class SantaEvent {
  private flight: Flight | null = null;
  private mesh: SantaMesh | null = null;
  private readonly at = new Vector3();

  constructor(private readonly kit: StageKit) {}

  /** Il traverse le ciel (debug, e2e). */
  get active(): boolean {
    return this.flight !== null;
  }

  /** Ce que le copilote peut toucher : le traîneau et son attelage. */
  collect(out: Object3D[]): void {
    if (this.flight && this.mesh) out.push(this.mesh);
  }

  owns(root: Object3D): boolean {
    return this.flight !== null && root === this.mesh;
  }

  start(): boolean {
    const moonX = this.flight ? null : this.moonInView();
    if (moonX === null) return false;
    const cam = this.kit.world.camera;
    const halfFov = Math.atan(Math.tan((cam.fov * DEG) / 2) * cam.aspect);
    const mesh = (this.mesh ??= createSantaMesh());
    this.kit.group.add(mesh);
    const route = santaRoute(moonX, halfFov, reachOf(mesh));
    this.flight = { route, t: 0, greeted: false, answer: null };
    this.place(this.flight, mesh);
    this.kit.out.bells();
    return true;
  }

  /** Coup de sifflet : il répondra, s'il est dans le ciel. */
  whistle(): boolean {
    if (!this.flight) return false;
    this.flight.answer = SANTA.answerAfter;
    return true;
  }

  update(dt: number): void {
    const flight = this.flight;
    const mesh = this.mesh;
    if (!flight || !mesh) return;
    flight.t += dt;
    if (!flight.greeted && flight.t >= SANTA.helloAt) {
      flight.greeted = true;
      this.kit.out.say('santaMerryChristmas');
    }
    if (flight.answer !== null) {
      flight.answer -= dt;
      if (flight.answer <= 0) {
        flight.answer = null;
        this.kit.out.say('santaHoHoHo');
      }
    }
    if (flight.t >= flight.route.seconds) {
      this.kit.group.remove(mesh);
      this.flight = null;
      return;
    }
    this.place(flight, mesh);
  }

  dispose(): void {
    if (this.mesh) {
      this.kit.group.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
    }
    this.mesh = null;
    this.flight = null;
  }

  /** Où est la Lune dans l'image (x normalisé), ou `null` si on ne la voit pas. */
  private moonInView(): number | null {
    const cam = this.kit.world.camera;
    const v = this.at.copy(MOON_DIR).multiplyScalar(SKY_BODY_DISTANCE).add(cam.position);
    v.project(cam);
    const seen = v.z < 1 && Math.abs(v.x) < MOON_FRAME_X && Math.abs(v.y) < MOON_FRAME_Y;
    return seen ? v.x : null;
  }

  /** Sur sa trajectoire vers la Lune, de profil, le nez dans le sens de la traversée. */
  private place(flight: Flight, mesh: SantaMesh): void {
    const { route } = flight;
    const p = santaAt(route, Math.min(flight.t, route.seconds));
    const yaw = MOON_YAW + p.yaw;
    const pitch = MOON_PITCH + p.pitch;
    const flat = Math.cos(pitch);
    this.at.set(flat * Math.cos(yaw), Math.sin(pitch), -flat * Math.sin(yaw));
    mesh.position.copy(this.kit.world.camera.position).addScaledVector(this.at, SANTA.distance);
    mesh.rotation.set(0, yaw - (route.side * Math.PI) / 2, p.slope, 'YZX');
  }
}

/** L'attelage vu de la caméra : les rennes devant le Père Noël, la hotte derrière (rad). */
function reachOf(mesh: SantaMesh): SantaReach {
  const box = mesh.geometry.boundingBox;
  if (!box) return { ahead: 0, behind: 0 };
  const angle = (x: number): number => Math.atan((Math.abs(x) * SCALE) / SANTA.distance);
  return { ahead: angle(box.max.x), behind: angle(box.min.x) };
}

/** Silhouette sombre, sans brouillard ni lumière : la lanterne garde sa couleur. */
function createSantaMesh(): SantaMesh {
  const mesh = new Mesh(
    createSantaSleigh(),
    new MeshBasicMaterial({ vertexColors: true, fog: false }),
  );
  mesh.name = 'santa';
  mesh.scale.setScalar(SCALE);
  return mesh;
}
