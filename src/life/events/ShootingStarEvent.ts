import {
  AdditiveBlending,
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { SHOOTING_STAR, shootingStarAt } from '../shootingStar';
import type { StageKit } from './StageKit';

/**
 * Étoile filante (GDD §6.3), la nuit : une traînée qui glisse dans le ciel devant la caméra.
 * Sa texture est partagée d'une étoile à l'autre.
 */
export class ShootingStarEvent {
  private star: { mesh: Mesh; t: number; side: 1 | -1 } | null = null;
  private readonly texture: Texture;

  constructor(private readonly kit: StageKit) {
    this.texture = createStreakTexture();
  }

  start(side: 1 | -1): boolean {
    if (this.star) return false;
    const material = new MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      fog: false,
    });
    const geometry = new PlaneGeometry(26, 1.2);
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = -1;
    this.kit.group.add(mesh);
    this.star = { mesh, t: 0, side };
    return true;
  }

  update(dt: number): void {
    const star = this.star;
    if (!star) return;
    star.t += dt;
    const cam = this.kit.world.camera;
    const u = star.t / SHOOTING_STAR.seconds;
    // Dans le ciel devant la caméra, glisse de côté en descendant, la tête en avant.
    const place = shootingStarAt(star.side, Math.min(1, u));
    star.mesh.position.set(place.x, place.y, -SHOOTING_STAR.depth);
    star.mesh.position.applyQuaternion(cam.quaternion).add(cam.position);
    star.mesh.quaternion.copy(cam.quaternion);
    star.mesh.rotateZ(place.angle);
    (star.mesh.material as MeshBasicMaterial).opacity = Math.sin(Math.PI * Math.min(1, u));
    if (u >= 1) {
      this.kit.release(star.mesh, this.texture);
      this.star = null;
    }
  }

  dispose(): void {
    if (this.star) this.kit.release(this.star.mesh, this.texture);
    this.star = null;
    this.texture.dispose();
  }
}

/** Traînée d'étoile filante : tête brillante à droite, queue qui s'efface. */
export function createStreakTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, 'rgba(255,240,200,0)');
    g.addColorStop(0.85, 'rgba(255,250,230,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(250, 2);
    ctx.lineTo(256, 8);
    ctx.lineTo(250, 14);
    ctx.closePath();
    ctx.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
