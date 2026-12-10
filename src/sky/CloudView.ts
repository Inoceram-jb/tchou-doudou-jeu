import {
  BufferAttribute,
  Color,
  Euler,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLOUDS, cloudDrift, skyDirection, type CloudSpec } from './clouds';

/** Dessus blanc, dessous plat un peu bleuté : un nuage de livre d'images. */
const TOP = new Color('#FFFFFF');
const BOTTOM = new Color('#D3DFEE');
/** Sous l'averse, les nuages tournent au gris (avec le ciel couvert). */
const OVERCAST = new Color('#A9B2BF');
/** Part de la teinte de l'heure (aube, crépuscule) que prennent les nuages. */
const TINT_SHARE = 0.6;

/**
 * Nuages du jour (`clouds.ts`) : un seul maillage, sans lumière ni brouillard, qui suit la caméra
 * comme le Soleil. Ils s'effacent la nuit, se teintent à l'aube et au crépuscule, grisent sous
 * l'averse ; le vent les balance doucement.
 */
export class CloudView {
  readonly group = new Group();
  private readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  private time = 0;

  constructor(clouds: readonly CloudSpec[]) {
    this.mesh = new Mesh(
      cloudGeometry(clouds),
      new MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false, opacity: 0 }),
    );
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.name = 'clouds';
    this.group.add(this.mesh);
  }

  /** `day` 0..1 (0 la nuit) ; `veil` : ciel couvert 0..1 ; `tint` : teinte de l'heure. */
  update(dt: number, day: number, veil: number, tint: Color, tintAmount: number): void {
    this.time += dt;
    // Tourner le groupe de +δ fait baisser l'azimut (`atan2(z, x)`) de δ.
    this.group.rotation.y = -cloudDrift(this.time);
    const material = this.mesh.material;
    material.opacity = day;
    this.mesh.visible = day > 0.01;
    material.color.copy(TOP).lerp(tint, tintAmount * TINT_SHARE).lerp(OVERCAST, veil);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

export function cloudGeometry(clouds: readonly CloudSpec[]): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const euler = new Euler();
  const center = new Vector3();
  const unit = new Vector3(1, 1, 1);
  const color = new Color();
  for (const cloud of clouds) {
    const dir = skyDirection(cloud.azimuth, cloud.elevation);
    center.set(dir.x, dir.y, dir.z).multiplyScalar(CLOUDS.distance);
    // Le nuage s'étale le long de l'horizon et nous fait face.
    rotation.setFromEuler(euler.set(0, -cloud.azimuth - Math.PI / 2, 0));
    matrix.compose(center, rotation, unit);
    const top = Math.max(...cloud.puffs.map((p) => p.y + p.r));
    for (const puff of cloud.puffs) {
      const sphere = new SphereGeometry(puff.r, 14, 8);
      sphere.deleteAttribute('uv');
      sphere.deleteAttribute('normal');
      sphere.translate(puff.x, puff.y, puff.z);
      const pos = sphere.getAttribute('position');
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        // Dessous plat, à la base du nuage.
        const y = Math.max(0, pos.getY(i));
        pos.setY(i, y);
        color.copy(BOTTOM).lerp(TOP, Math.min(1, (y / top) * 1.6));
        colors.set([color.r, color.g, color.b], i * 3);
      }
      sphere.setAttribute('color', new BufferAttribute(colors, 3));
      sphere.applyMatrix4(matrix);
      parts.push(sphere);
    }
  }
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  return merged;
}
