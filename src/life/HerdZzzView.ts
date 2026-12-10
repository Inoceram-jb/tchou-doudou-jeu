import {
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Vector3,
  type Camera,
} from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { letterTexture } from '../ui/emojiTexture';
import type { LiveAgent } from './AgentCrowd';
import { MAX_AGENTS } from './AgentCrowd';
import { sleepingHerds, type ZzzSpot } from './herdZzz';

/** Trois « Z » par troupeau, comme au-dessus de la loco endormie (`ZzzView`). */
const LETTERS = 3;
/** Durée de la montée d'un « Z » (s), et sa hauteur (m). */
const RISE = 2.4;
const CLIMB = 2.4;

const m = new Matrix4();
const pos = new Vector3();
const size = new Vector3();

/**
 * « Zzz » au-dessus des troupeaux endormis (addendum 0.2, V4) : tous les « Z » dans un seul
 * maillage instancié (un seul draw call), tournés vers la caméra. Ils montent en grossissant ;
 * une instance n'a pas d'opacité propre : ils naissent et s'effacent par leur taille.
 */
export class HerdZzzView {
  readonly mesh: InstancedMesh;
  private readonly spots: ZzzSpot[] = Array.from({ length: MAX_AGENTS }, () => ({
    x: 0,
    y: 0,
    z: 0,
  }));
  private time = 0;

  constructor() {
    const material = new MeshBasicMaterial({
      map: letterTexture('Z', '#FFFFFF'),
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, MAX_AGENTS * LETTERS);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.name = 'agents:zzz';
  }

  update(dt: number, agents: Iterable<LiveAgent>, origin: FloatingOrigin, camera: Camera): void {
    this.time += dt;
    const herds = sleepingHerds(agents, this.spots);
    let n = 0;
    for (let h = 0; h < herds; h++) {
      const spot = this.spots[h] as ZzzSpot;
      // Décalage propre au troupeau (stable : il tient à sa place, pas à son rang).
      const phase = Math.abs(spot.x * 0.37 + spot.z * 0.21) % RISE;
      for (let i = 0; i < LETTERS; i++) {
        const t = ((this.time + phase + (i * RISE) / LETTERS) % RISE) / RISE;
        const grow = (0.7 + 0.9 * t) * Math.min(1, t * 5) * Math.min(1, (1 - t) * 4);
        pos.set(
          origin.toRenderX(spot.x) + Math.sin(t * 5 + i) * 0.35,
          spot.y + t * CLIMB,
          origin.toRenderZ(spot.z),
        );
        size.setScalar(Math.max(grow, 1e-3));
        this.mesh.setMatrixAt(n++, m.compose(pos, camera.quaternion, size));
      }
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
    this.mesh.dispose();
  }
}
