import { BatchedMesh, Color, Matrix4, Quaternion, Vector3, type Material } from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import {
  createDecorGeometry,
  DECOR_INFO,
  DECOR_KINDS,
  isLandmark,
  type DecorKind,
  type Landmark,
} from '../models/decor';
import type { DecorItem } from './chunkDecor';
import { decorKept, FILLER_DECOR } from './decorThinning';
import type { DecorSpot } from '../edu/challengeTarget';
import type { BaseColor } from '../models/palette';
import { PASTELS as PASTEL_HEX, pastelIndex, repaintTint } from './houseColors';
import { blinkGlow, BOING, BLINK, boingScale } from '../copilot/touchFx';

const MAX_INSTANCES = 9000;
/** Hauteur de l'ampoule d'un lampadaire (modèle `lamppost`), à l'échelle 1. */
const LAMP_BULB_Y = 3.5;
/**
 * Données par instance : x, y, z, rotation, échelle (pour reconstruire la matrice), rôle
 * (`ROLE`), type et teinte (objet touché par le copilote).
 */
const STRIDE = 8;
/**
 * Décor ordinaire ; de remplissage (éclairci par la qualité adaptative) ; ou posé avec une
 * clairière (maison du défi « Où est… ? ») : toujours affiché, il efface le décor trop proche.
 */
const ROLE = { plain: 0, filler: 1, clearing: 2 } as const;

/** Autour d'une maison du défi : le décor dont l'emprise entre dans ce cercle s'efface. */
interface Clearing {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}
const PASTELS = PASTEL_HEX.map((hex) => new Color(hex));
/** Ligne de vue de la cinématique : ce décor bas ou fin ne masque pas la loco. */
const SEE_THROUGH: ReadonlySet<DecorKind> = new Set(['flowers', 'fence', 'lamppost', 'scarecrow']);

/** Objet touché par le copilote : il fait boing ou clignote (maison). */
export type DecorPoke = 'boing' | 'blink';
interface DecorAnim {
  readonly id: number;
  readonly effect: DecorPoke;
  t: number;
}

const UP = new Vector3(0, 1, 0);
const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();
const matrix = new Matrix4();
const tint = new Color();

/**
 * Décor instancié dans un seul `BatchedMesh` : tous les types d'objets en un draw call, avec
 * culling par instance (caméra et ombre). Les instances sont ajoutées par lot (un chunk) et
 * libérées quand le lot disparaît ; les emplacements libérés sont réutilisés.
 */
export class DecorView {
  readonly mesh: BatchedMesh;
  private readonly geometryIds = new Map<DecorKind, number>();
  private readonly byKey = new Map<string, number[]>();
  private readonly data = new Float64Array(MAX_INSTANCES * STRIDE);
  private live = 0;
  /** Ampoules des lampadaires de chaque lot (coordonnées absolues x, y, z à la suite). */
  private readonly lamps = new Map<string, number[]>();
  private lampChanges = 0;
  /** Lieux remarquables de chaque lot (autocollants, addendum 0.4). */
  private readonly landmarks = new Map<
    string,
    { readonly kind: Landmark; readonly x: number; readonly z: number }[]
  >();
  /** Part du décor de remplissage affichée (qualité adaptative). */
  private density = 1;
  private readonly anims: DecorAnim[] = [];
  /** Bâtiments repeints par le défi « Où est… ? ». */
  private readonly repainted = new Map<number, BaseColor>();
  /** Clairières des lots posés avec `clearing` (maison du défi), par lot. */
  private readonly clearings = new Map<string, Clearing[]>();

  constructor(
    material: Material,
    private readonly origin: FloatingOrigin,
  ) {
    const geometries = DECOR_KINDS.map((kind) => [kind, createDecorGeometry(kind)] as const);
    const vertices = geometries.reduce((n, [, g]) => n + g.getAttribute('position').count, 0);
    this.mesh = new BatchedMesh(MAX_INSTANCES, vertices, 0, material);
    this.mesh.name = 'decor';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.sortObjects = false;
    // La sphère englobante d'un BatchedMesh est calculée une seule fois par Three (au premier
    // rendu) et jamais invalidée par setMatrixAt : en roulant, tout le décor finissait culé
    // (ombres comprises encore visibles). Le culling par instance suffit.
    this.mesh.frustumCulled = false;
    for (const [kind, geometry] of geometries) {
      this.geometryIds.set(kind, this.mesh.addGeometry(geometry));
      geometry.dispose();
    }
  }

  get instanceCount(): number {
    return this.live;
  }

  /** Lieu remarquable (l'oasis) à moins de `radius` de (x, z), coordonnées absolues. */
  landmarkNear(x: number, z: number, radius: number): Landmark | null {
    for (const spots of this.landmarks.values()) {
      for (const s of spots) {
        const dx = s.x - x;
        const dz = s.z - z;
        if (dx * dx + dz * dz < radius * radius) return s.kind;
      }
    }
    return null;
  }

  /** Change à chaque ajout ou retrait de lampadaires (les halos se recalculent). */
  get lampVersion(): number {
    return this.lampChanges;
  }

  /** Ampoules de tous les lampadaires, en coordonnées de rendu (x, y, z à la suite). */
  lampPositions(out: number[]): void {
    out.length = 0;
    for (const xyz of this.lamps.values()) {
      for (let i = 0; i < xyz.length; i += 3) {
        if (this.cleared(xyz[i] as number, xyz[i + 2] as number, 'lamppost')) continue;
        out.push(
          this.origin.toRenderX(xyz[i] as number),
          xyz[i + 1] as number,
          this.origin.toRenderZ(xyz[i + 2] as number),
        );
      }
    }
  }

  has(key: string): boolean {
    return this.byKey.has(key);
  }

  /**
   * Ajoute un lot d'objets ; renvoie leurs instances. Avec `clearing` (maison du défi « Où
   * est… ? ») : tant que le lot est là, tout autre décor à moins de `clearing` m de l'emprise
   * de ses objets s'efface, même celui des chunks construits ensuite.
   */
  addBatch(key: string, items: readonly DecorItem[], clearing?: number): readonly number[] {
    const ids: number[] = [];
    for (const item of items) {
      if (this.live >= MAX_INSTANCES) break;
      const id = this.mesh.addInstance(this.geometryIds.get(item.kind) as number);
      const o = id * STRIDE;
      this.data[o] = item.x;
      this.data[o + 1] = item.y;
      this.data[o + 2] = item.z;
      this.data[o + 3] = item.rotation;
      this.data[o + 4] = item.scale;
      this.data[o + 5] =
        clearing !== undefined
          ? ROLE.clearing
          : FILLER_DECOR.has(item.kind)
            ? ROLE.filler
            : ROLE.plain;
      this.data[o + 6] = DECOR_KINDS.indexOf(item.kind);
      this.data[o + 7] = item.tint;
      this.place(id);
      this.mesh.setVisibleAt(id, this.shown(id));
      this.mesh.setColorAt(id, tintFor(item.kind, item.tint));
      ids.push(id);
      this.live++;
      if (item.kind === 'lamppost') {
        let lamps = this.lamps.get(key);
        if (!lamps) this.lamps.set(key, (lamps = []));
        lamps.push(item.x, item.y + LAMP_BULB_Y * item.scale, item.z);
      }
      if (isLandmark(item.kind)) {
        let spots = this.landmarks.get(key);
        if (!spots) this.landmarks.set(key, (spots = []));
        spots.push({ kind: item.kind, x: item.x, z: item.z });
      }
    }
    this.byKey.set(key, ids);
    if (this.lamps.has(key)) this.lampChanges++;
    if (clearing !== undefined && ids.length > 0) {
      const circles = items
        .slice(0, ids.length)
        .map((i) => ({ x: i.x, z: i.z, radius: DECOR_INFO[i.kind].radius * i.scale + clearing }));
      this.clearings.set(key, circles);
      this.refreshVisibility();
    }
    return ids;
  }

  removeBatch(key: string): void {
    const ids = this.byKey.get(key);
    if (!ids) return;
    for (const id of ids) {
      this.mesh.deleteInstance(id);
      this.repainted.delete(id);
    }
    this.live -= ids.length;
    // L'emplacement sera réutilisé : plus d'animation dessus.
    for (let i = this.anims.length - 1; i >= 0; i--) {
      if (ids.includes((this.anims[i] as DecorAnim).id)) this.anims.splice(i, 1);
    }
    this.byKey.delete(key);
    this.landmarks.delete(key);
    if (this.lamps.delete(key)) this.lampChanges++;
    if (this.clearings.delete(key)) this.refreshVisibility();
  }

  /** Qualité adaptative : ne garde que cette part (0 à 1) du décor de remplissage. */
  setDensity(density: number): void {
    if (density === this.density) return;
    this.density = density;
    this.refreshVisibility();
  }

  /** Recalcule ce qui s'affiche (densité, clairières) ; les halos des lampadaires suivent. */
  private refreshVisibility(): void {
    for (const ids of this.byKey.values()) {
      for (const id of ids) this.mesh.setVisibleAt(id, this.shown(id));
    }
    if (this.lamps.size > 0) this.lampChanges++;
  }

  /**
   * Ligne de vue de la cinématique (addendum 0.2 CAM3), vue de dessus : un objet affiché coupe-t-il
   * le segment `a` → `b` (coordonnées absolues) ? Son emprise (rayon × échelle) compte, pas sa
   * hauteur ; une caméra posée dans un objet est masquée. Appelée à chaque plan fixe, pas à
   * chaque image.
   */
  blocksSight(a: { readonly x: number; readonly z: number }, b: typeof a): boolean {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length2 = Math.max(dx * dx + dz * dz, 1e-9);
    for (const ids of this.byKey.values()) {
      for (const id of ids) {
        const o = id * STRIDE;
        const kind = DECOR_KINDS[this.data[o + 6] as number] as DecorKind;
        if (SEE_THROUGH.has(kind)) continue;
        const cx = this.data[o] as number;
        const cz = this.data[o + 2] as number;
        const t = Math.min(1, Math.max(0, ((cx - a.x) * dx + (cz - a.z) * dz) / length2));
        const radius = DECOR_INFO[kind].radius * (this.data[o + 4] as number);
        if (Math.hypot(a.x + dx * t - cx, a.z + dz * t - cz) < radius && this.shown(id)) {
          return true;
        }
      }
    }
    return false;
  }

  /** Type et teinte de l'instance `id` (lancer de rayon du copilote). */
  info(id: number): { kind: DecorKind; tint: number } | null {
    const o = id * STRIDE;
    const kind = DECOR_KINDS[this.data[o + 6] ?? -1];
    return kind ? { kind, tint: this.data[o + 7] ?? 0 } : null;
  }

  /**
   * Défi « Où est… ? » : ce bâtiment du décor (la maison posée pour le défi) est repeint en
   * `color`, ou retrouve sa couleur (`null`) : c'est la teinte de l'instance qui change.
   */
  repaint(id: number, color: BaseColor | null): void {
    if (color) this.repainted.set(id, color);
    else this.repainted.delete(id);
    this.tint(id, 1);
  }

  /** Couleur d'un bâtiment repeint par le défi, sinon `null`. */
  repaintedColor(id: number): BaseColor | null {
    return this.repainted.get(id) ?? null;
  }

  /** Chaque instance visible (id, position absolue, type, teinte) : défi, debug et e2e. */
  *instances(): IterableIterator<DecorSpot> {
    for (const ids of this.byKey.values()) {
      for (const id of ids) {
        const info = this.info(id);
        if (!info || !this.shown(id)) continue;
        const o = id * STRIDE;
        yield {
          id,
          x: this.data[o] ?? 0,
          y: this.data[o + 1] ?? 0,
          z: this.data[o + 2] ?? 0,
          kind: info.kind,
          tint: info.tint,
        };
      }
    }
  }

  /** Le copilote a touché cette instance : boing, ou clignotement pour une maison. */
  poke(id: number, effect: DecorPoke): void {
    const running = this.anims.find((a) => a.id === id);
    if (running) running.t = 0;
    else this.anims.push({ id, effect, t: 0 });
  }

  /** Animations en cours (à chaque image). */
  update(dt: number): void {
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i] as DecorAnim;
      a.t += dt;
      const done = a.t >= (a.effect === 'boing' ? BOING.seconds : BLINK.seconds);
      if (a.effect === 'boing') this.place(a.id, done ? 1 : boingScale(a.t));
      else this.tint(a.id, done ? 1 : blinkGlow(a.t));
      if (done) this.anims.splice(i, 1);
    }
  }

  onOriginShift(): void {
    for (const ids of this.byKey.values()) for (const id of ids) this.place(id);
  }

  dispose(): void {
    this.mesh.dispose();
    this.byKey.clear();
    this.live = 0;
  }

  private shown(id: number): boolean {
    const o = id * STRIDE;
    const role = this.data[o + 5];
    if (role === ROLE.clearing) return true;
    const x = this.data[o] as number;
    const z = this.data[o + 2] as number;
    const kind = DECOR_KINDS[this.data[o + 6] as number] as DecorKind;
    if (this.cleared(x, z, kind)) return false;
    return role !== ROLE.filler || decorKept(x, z, this.density);
  }

  /** Un objet de ce type posé en (x, z) entre-t-il dans une clairière ? */
  private cleared(x: number, z: number, kind: DecorKind): boolean {
    if (this.clearings.size === 0) return false;
    const r = DECOR_INFO[kind].radius;
    for (const circles of this.clearings.values()) {
      for (const c of circles) {
        if (Math.hypot(x - c.x, z - c.z) < c.radius + r) return true;
      }
    }
    return false;
  }

  private tint(id: number, glow: number): void {
    const info = this.info(id);
    if (!info) return;
    const color = this.repainted.get(id);
    const base = color ? repaintTint(info.kind, color, tint) : tintFor(info.kind, info.tint);
    this.mesh.setColorAt(id, base.multiplyScalar(glow));
  }

  /** Matrice de l'instance ; `stretch` : boing (hauteur étirée, largeur compensée). */
  private place(id: number, stretch = 1): void {
    const o = id * STRIDE;
    position.set(
      this.origin.toRenderX(this.data[o] ?? 0),
      this.data[o + 1] ?? 0,
      this.origin.toRenderZ(this.data[o + 2] ?? 0),
    );
    rotation.setFromAxisAngle(UP, this.data[o + 3] ?? 0);
    const s = this.data[o + 4] ?? 1;
    const wide = s * (1 - (stretch - 1) / 2);
    scale.set(wide, s * stretch, wide);
    this.mesh.setMatrixAt(id, matrix.compose(position, rotation, scale));
  }
}

function tintFor(kind: DecorKind, t: number): Color {
  switch (DECOR_INFO[kind].tint) {
    case 'leaf':
      return tint.setRGB(0.86 + 0.28 * t, 0.92 + 0.14 * t, 0.86 + 0.08 * t);
    case 'pastel':
      return tint.copy(PASTELS[pastelIndex(t)] as Color);
    case 'none':
      return tint.setRGB(1, 1, 1);
  }
}
