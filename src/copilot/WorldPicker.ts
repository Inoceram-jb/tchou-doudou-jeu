import { Raycaster, Vector2, type Camera, type Intersection, type Object3D } from 'three';

/**
 * Une couche d'objets que le copilote peut toucher : ses objets racines (testés avec leurs
 * enfants) et ce que devient un impact. `resolve` renvoie `null` pour un objet qui ne fait
 * qu'arrêter le rayon (sol, voie, pont…).
 */
export interface Pickable<T> {
  objects(): readonly Object3D[];
  resolve(hit: Intersection): T | null;
}

/**
 * « Toucher le monde » (GDD §11) : lancer de rayon depuis la caméra au point cliqué ; le plus
 * proche objet touché l'emporte (une maison derrière une colline n'est pas touchée). `pickAll` :
 * tout ce qui est sous le curseur, un rayon par point de sa surface.
 */
export class WorldPicker<T> {
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly hits: Intersection[] = [];
  private readonly owners = new Map<Object3D, Pickable<T>>();
  private readonly roots: Object3D[] = [];
  private lastDistance = Infinity;

  constructor(
    private readonly layers: readonly Pickable<T>[],
    /** Deux résultats désignent-ils le même objet ? (`pickAll` ne le garde qu'une fois.) */
    private readonly same: (a: T, b: T) => boolean = Object.is,
    far = 320,
  ) {
    this.raycaster.far = far;
  }

  /** (x, y) : coordonnées normalisées de l'écran (−1 à 1). */
  pick(camera: Camera, x: number, y: number): T | null {
    this.prepare(camera);
    return this.cast(camera, x, y);
  }

  /** `points` : x, y à plat. Remplit `out` avec les objets touchés, sans doublon. */
  pickAll(camera: Camera, points: readonly number[], out: T[]): T[] {
    out.length = 0;
    this.prepare(camera);
    for (let i = 0; i + 1 < points.length; i += 2) {
      const target = this.cast(camera, points[i] as number, points[i + 1] as number);
      if (target !== null && !out.some((t) => this.same(t, target))) out.push(target);
    }
    return out;
  }

  private prepare(camera: Camera): void {
    this.owners.clear();
    this.roots.length = 0;
    for (const layer of this.layers) {
      for (const object of layer.objects()) {
        if (!object.visible) continue;
        this.owners.set(object, layer);
        this.roots.push(object);
      }
    }
    camera.updateMatrixWorld();
  }

  /** Distance (m) du premier objet visible sur le rayon de ce point, `Infinity` si rien. */
  firstHitDistance(camera: Camera, x: number, y: number): number {
    this.prepare(camera);
    this.cast(camera, x, y);
    return this.lastDistance;
  }

  private cast(camera: Camera, x: number, y: number): T | null {
    this.lastDistance = Infinity;
    this.raycaster.setFromCamera(this.ndc.set(x, y), camera);
    this.hits.length = 0;
    this.raycaster.intersectObjects(this.roots, true, this.hits);
    for (const hit of this.hits) {
      const layer = this.ownerOf(hit.object);
      // Un objet caché (enfant invisible) ne compte pas.
      if (!layer || !visibleUpTo(hit.object, this.owners)) continue;
      this.lastDistance = hit.distance;
      return layer.resolve(hit);
    }
    return null;
  }

  private ownerOf(object: Object3D): Pickable<T> | undefined {
    for (let o: Object3D | null = object; o; o = o.parent) {
      const layer = this.owners.get(o);
      if (layer) return layer;
    }
    return undefined;
  }
}

function visibleUpTo(object: Object3D, roots: ReadonlyMap<Object3D, unknown>): boolean {
  for (let o: Object3D | null = object; o; o = o.parent) {
    if (!o.visible) return false;
    if (roots.has(o)) return true;
  }
  return true;
}
