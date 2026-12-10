import { Color, DynamicDrawUsage, InstancedMesh, Matrix4, type Material } from 'three';
import { BASE_COLORS, PALETTE } from '../models/palette';
import { createUmbrellaGeometry, umbrellaMatrix, type UmbrellaCarrier } from '../models/umbrella';
import { umbrellaColor, Umbrellas } from './umbrellas';

/** Plafond de parapluies affichés (les piétons et les enfants d'une ville, largement). */
const MAX_UMBRELLAS = 96;
const COLORS = BASE_COLORS.map((c) => new Color(PALETTE[c]));

const local = new Matrix4();
const m = new Matrix4();

/**
 * Parapluies des piétons et des enfants (addendum 0.3 §5) : un seul maillage instancié pour tous
 * (1 draw call, seulement quand il pleut), chacun de sa couleur, posé sur la matrice de son
 * porteur : il suit ses réactions (coucou, saut).
 */
export class UmbrellaView {
  readonly mesh: InstancedMesh;
  private readonly state = new Umbrellas();
  private count = 0;

  constructor(material: Material) {
    this.mesh = new InstancedMesh(createUmbrellaGeometry(), material, MAX_UMBRELLAS);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    // Pas d'ombre portée : elle coûterait un second draw call (passe d'ombre) pour une tache
    // minuscule sous le porteur, qui a déjà la sienne.
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.name = 'umbrellas';
  }

  /** Parapluies affichés (debug, e2e). */
  get liveCount(): number {
    return this.count;
  }

  /** Début d'image ; `raining` : l'averse tombe. Faux si aucun parapluie n'est sorti. */
  begin(dt: number, raining: boolean): boolean {
    this.state.update(dt, raining);
    this.count = 0;
    return this.state.anyOpen;
  }

  /** Le parapluie de ce porteur, dont `body` est la matrice d'instance de cette image. */
  add(kind: UmbrellaCarrier, seed: number, body: Matrix4): void {
    const open = this.state.openness(seed);
    if (open <= 0 || this.count >= MAX_UMBRELLAS) return;
    this.mesh.setMatrixAt(this.count, m.multiplyMatrices(body, umbrellaMatrix(kind, open, local)));
    this.mesh.setColorAt(this.count, COLORS[umbrellaColor(seed)] as Color);
    this.count++;
  }

  /** Fin d'image : rien n'est dessiné quand tous les parapluies sont rangés. */
  end(): void {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count === 0) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
