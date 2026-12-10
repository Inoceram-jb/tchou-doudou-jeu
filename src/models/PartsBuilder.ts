import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Euler,
  Matrix4,
  Quaternion,
  Vector3,
  type ColorRepresentation,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const KEPT_ATTRIBUTES = ['position', 'normal', 'uv'] as const;

/**
 * `glow` d'une pièce qui s'allume la nuit de sa propre couleur (la lanterne rouge du fourgon),
 * au lieu de la lueur chaude commune (`toyMaterials`).
 */
export const GLOW_OWN = 2;

/**
 * Options d'une pièce : `glow` = 1 pour ce qui s'allume la nuit (fenêtres, ampoules), `GLOW_OWN`
 * pour ce qui s'allume de sa couleur.
 */
export interface PartOptions {
  readonly glow?: number;
}

export interface PartTransform {
  readonly position?: readonly [number, number, number];
  readonly rotation?: readonly [number, number, number];
  readonly scale?: readonly [number, number, number];
}

/**
 * Assemble des primitives (formes arrondies) en une seule géométrie colorée par sommet :
 * un véhicule ou un objet de décor = un seul draw call (GDD §15.4). Chaque sommet porte aussi
 * une lueur de nuit (`glow`, 0 ou 1), lue par le matériau partagé (`toyMaterials`).
 * Les géométries passées sont consommées (libérées après fusion).
 */
export class PartsBuilder {
  private readonly parts: BufferGeometry[] = [];
  private readonly color = new Color();
  private readonly matrix = new Matrix4();

  add(
    geometry: BufferGeometry,
    color: ColorRepresentation,
    t: PartTransform = {},
    options: PartOptions = {},
  ): this {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (part !== geometry) geometry.dispose();
    for (const name of Object.keys(part.attributes)) {
      if (!(KEPT_ATTRIBUTES as readonly string[]).includes(name)) part.deleteAttribute(name);
    }
    this.place(part, t);
    this.color.set(color);
    const count = part.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = this.color.r;
      colors[i * 3 + 1] = this.color.g;
      colors[i * 3 + 2] = this.color.b;
    }
    part.setAttribute('color', new BufferAttribute(colors, 3));
    part.setAttribute(
      'glow',
      new BufferAttribute(new Float32Array(count).fill(options.glow ?? 0), 1),
    );
    this.parts.push(part);
    return this;
  }

  /**
   * Pose un modèle déjà assemblé (sortie de `build`) sans le repeindre : ses couleurs et sa
   * lueur restent (un ourson et ses yeux noirs, plongé dans la mare de caramel). Consommé.
   */
  addBuilt(built: BufferGeometry, t: PartTransform = {}): this {
    const part = built.index ? built.toNonIndexed() : built;
    if (part !== built) built.dispose();
    this.place(part, t);
    this.parts.push(part);
    return this;
  }

  private place(part: BufferGeometry, t: PartTransform): void {
    const p = t.position ?? [0, 0, 0];
    const r = t.rotation ?? [0, 0, 0];
    const s = t.scale ?? [1, 1, 1];
    this.matrix.compose(
      new Vector3(p[0], p[1], p[2]),
      new Quaternion().setFromEuler(new Euler(r[0], r[1], r[2])),
      new Vector3(s[0], s[1], s[2]),
    );
    part.applyMatrix4(this.matrix);
  }

  build(): BufferGeometry {
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts.length = 0;
    if (!merged) throw new Error('PartsBuilder : fusion impossible (attributs incompatibles)');
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  }
}
