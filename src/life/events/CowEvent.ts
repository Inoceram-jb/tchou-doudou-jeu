import type { Mesh, Object3D } from 'three';
import { createAnimalGeometry } from '../../models/animals';
import { newPose } from '../../track/segments';
import { AGENT_SCALE } from '../AgentView';
import { CowOnTrack, COW_STOP_GAP } from '../CowOnTrack';
import type { StageKit } from './StageKit';

/**
 * Vache sur la voie (GDD §6.3) : couchée de travers devant le train, elle s'en va en
 * trottinant au coup de sifflet. La logique est dans `CowOnTrack` (pure) ; ici, son image.
 */
export class CowEvent {
  /** Vache sur la voie en cours (le monde en tire un plafond de vitesse). */
  cow: CowOnTrack | null = null;
  private mesh: Mesh | null = null;
  private side = 1;
  private readonly pose = newPose();

  constructor(private readonly kit: StageKit) {}

  /** Ce que le copilote peut toucher : la vache. */
  collect(out: Object3D[]): void {
    if (this.mesh) out.push(this.mesh);
  }

  /** La vache de la voie est-elle cette pièce ? */
  owns(object: Object3D): boolean {
    return object === this.mesh;
  }

  start(): boolean {
    if (this.cow) return false;
    const world = this.kit.world;
    const loco = world.loco();
    const speed = 13;
    const front = loco.centerS;
    const cowS = front + Math.max(70, (speed * speed) / 4 + COW_STOP_GAP + 25);
    const path = world.path;
    if (cowS > path.endS - 15 || world.featureAt(cowS)) return false;
    this.cow = new CowOnTrack(cowS);
    this.side = loco.heading > 0 ? 1 : -1;
    this.mesh = this.kit.mesh(createAnimalGeometry('cow'));
    this.mesh.scale.setScalar(AGENT_SCALE);
    this.kit.group.add(this.mesh);
    return true;
  }

  /** Coup de sifflet : la vache sort de la voie en trottinant. */
  whistle(): boolean {
    if (!this.cow?.whistle()) return false;
    this.kit.out.animal('moo');
    this.kit.out.say('bravo');
    return true;
  }

  update(dt: number, front: number, speed: number): void {
    const cow = this.cow;
    if (!cow || !this.mesh) return;
    const { world, out } = this.kit;
    if (cow.update(dt, front, speed)) {
      out.say('cowOnTrack');
      out.animal('moo');
    }
    const path = world.path;
    path.sample(cow.cowS, this.pose);
    const k = cow.leaveProgress;
    const side = this.side * k * 6;
    const x = this.pose.x - Math.sin(this.pose.heading) * side;
    const z = this.pose.z - Math.cos(this.pose.heading) * side;
    const y = k > 0 ? world.ground(x, z) : path.heightAt(cow.cowS) + 0.2;
    this.mesh.position.set(
      world.origin.toRenderX(x),
      y + (k > 0 && k < 1 ? 0.35 * Math.abs(Math.sin(k * Math.PI * 4)) : 0),
      world.origin.toRenderZ(z),
    );
    // De travers sur la voie, puis tournée vers le côté où elle s'en va.
    this.mesh.rotation.y = this.pose.heading + (this.side > 0 ? Math.PI / 2 : -Math.PI / 2);
    if (cow.done) {
      this.kit.release(this.mesh);
      this.mesh = null;
      this.cow = null;
    }
  }

  dispose(): void {
    if (this.mesh) this.kit.release(this.mesh);
    this.cow = null;
    this.mesh = null;
  }
}
