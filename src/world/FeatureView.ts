import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type BufferGeometry,
  type Material,
  type Vector3,
} from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { Pool } from '../core/Pool';
import {
  BARRIER_PIVOT_Y,
  CROSSING_POSTS,
  createBarrierArm,
  createBridge,
  createCrossing,
  createCrossingLights,
  createRedButte,
  createTunnelMound,
  createTunnelPortals,
  createViaduct,
} from '../models/features';
import { createCakeMound } from '../models/cakeMound';
import { addNightGlow } from '../models/toyMaterials';
import { createHarbour } from '../models/harbour';
import { createSeaBridge } from '../models/seaBridge';
import { RING_SECONDS as BLINK_SECONDS } from '../audio/CrossingBell';
import type { Segment } from '../track/segments';
import type { FeatureKind, TunnelMound } from './biomes';
import { BIOME_DEFS, FEATURES } from './biomes';
import { createRibbonGeometry, fillRibbon } from './courseRibbon';
import type { Course } from './featureCourses';
import { barrierClosed, cameraInMound } from './featureLogic';
import { harbourWaterSide } from './harbour';

/** Barrière relevée (rad) et vitesse de manœuvre (rad/s, ≈ 2 s pour se baisser). */
const BARRIER_OPEN = Math.PI / 2 - 0.08;
const BARRIER_SPEED = 0.8;
const LIGHT_ON = new Color('#FF3B30');
const LIGHT_OFF = new Color('#6B2A2A');
/** Butte effacée (opacité) et constante de temps du fondu (s). */
const MOUND_FADED = 0.3;
const MOUND_TAU = 0.25;

interface Ribbon {
  readonly mesh: Mesh<BufferGeometry, Material>;
  anchorX: number;
  anchorZ: number;
  /** Tracé dessiné, et sol sur lequel il est posé (pour le refaire, `refreshNear`). */
  course: Course | null;
  height: (x: number, z: number) => number;
}

const FLAT = (): number => 0;

/** Suit les pièces posées et reprises avec elles (les voitures qui attendent au passage à niveau). */
export interface PieceFollower {
  add(seg: Segment, courses: readonly Course[], ground: (x: number, z: number) => number): void;
  remove(seg: Segment): void;
}
const NO_FOLLOWER: PieceFollower = { add: () => undefined, remove: () => undefined };

interface Item {
  readonly kind: FeatureKind;
  readonly group: Group;
  readonly arms: Group[];
  readonly lights: MeshBasicMaterial | null;
  readonly mound: MeshStandardMaterial | null;
  readonly moundMesh: Mesh<BufferGeometry, Material> | null;
  /** Butte posée (selon le biome de la pièce). */
  moundKind: TunnelMound;
  seg: Segment | null;
  ribbons: Ribbon[];
  angle: number;
  opacity: number;
  blink: number;
}

/**
 * Pièces spéciales de la voie suivie (pont, viaduc, tunnel, passage à niveau) : un groupe par
 * pièce, en pool par type, géométries partagées. Anime les barrières et les feux du passage à
 * niveau, et efface la butte du tunnel quand la caméra y entre.
 */
export class FeatureView {
  readonly group = new Group();
  private readonly geometries: BufferGeometry[] = [];
  /** Buttes du tunnel, selon le biome (`BiomeDefinition.tunnelMound`). */
  private readonly mounds: Readonly<Record<TunnelMound, BufferGeometry>>;
  private readonly pools: Record<FeatureKind, Pool<Item>>;
  private readonly live = new Map<Segment, Item>();
  private readonly ribbons: Pool<Ribbon>;
  private closedDistance: number | null = null;
  private readonly roadMaterial = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  private readonly waterMaterial = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  constructor(
    private readonly material: Material,
    private readonly origin: FloatingOrigin,
    /** Ce qui suit les pièces posées et reprises (les voitures des passages à niveau). */
    private readonly followers: PieceFollower = NO_FOLLOWER,
  ) {
    this.group.name = 'features';
    const shared = <T extends BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const bridge = shared(createBridge());
    const viaduct = shared(createViaduct());
    const portals = shared(createTunnelPortals());
    this.mounds = {
      grass: shared(createTunnelMound()),
      redButte: shared(createRedButte()),
      cake: shared(createCakeMound()),
    };
    const mound = this.mounds.grass;
    const crossing = shared(createCrossing());
    const arm = shared(createBarrierArm());
    const lights = shared(createCrossingLights());
    const seaBridge = shared(createSeaBridge());
    const harbour = shared(createHarbour());
    const build: Record<FeatureKind, () => Item> = {
      bridge: () => this.item('bridge', [bridge]),
      viaduct: () => this.item('viaduct', [viaduct]),
      tunnel: () => this.item('tunnel', [portals], mound),
      crossing: () => this.item('crossing', [crossing], null, arm, lights),
      seaBridge: () => this.item('seaBridge', [seaBridge]),
      harbour: () => this.item('harbour', [harbour]),
    };
    this.ribbons = new Pool<Ribbon>(() => {
      const mesh = new Mesh(createRibbonGeometry(), this.roadMaterial as Material);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      return { mesh, anchorX: 0, anchorZ: 0, course: null, height: FLAT };
    });
    this.pools = Object.fromEntries(
      FEATURES.map((kind) => [kind, new Pool(build[kind])]),
    ) as Record<FeatureKind, Pool<Item>>;
  }

  get liveCount(): number {
    return this.live.size;
  }

  /**
   * Pose la pièce et, s'il y en a, les rubans de ses tracés (route, rivière) posés sur le sol
   * `height(x, z)` (hauteur absolue).
   */
  add(
    seg: Segment,
    courses: readonly Course[] = [],
    height: (x: number, z: number) => number = () => seg.y0,
  ): void {
    // La gare a sa propre vue (`StationView`).
    if (!seg.feature || seg.feature === 'station' || this.live.has(seg)) return;
    this.followers.add(seg, courses, height);
    const item = this.pools[seg.feature].acquire();
    item.seg = seg;
    for (const c of courses) {
      if (c.kind === 'valley') continue;
      const ribbon = this.ribbons.acquire();
      ribbon.anchorX = seg.start.x;
      ribbon.anchorZ = seg.start.z;
      ribbon.mesh.material = c.kind === 'road' ? this.roadMaterial : this.waterMaterial;
      ribbon.course = c;
      ribbon.height = height;
      fillRibbon(ribbon.mesh.geometry, c, ribbon.anchorX, ribbon.anchorZ, height);
      this.placeRibbon(ribbon);
      item.ribbons.push(ribbon);
      this.group.add(ribbon.mesh);
    }
    item.angle = BARRIER_OPEN;
    item.opacity = 1;
    item.blink = 0;
    if (item.moundMesh) {
      item.moundKind = BIOME_DEFS[seg.biome].tunnelMound;
      item.moundMesh.geometry = this.mounds[item.moundKind];
    }
    this.applyArms(item);
    this.applyMound(item);
    this.place(item);
    this.live.set(seg, item);
    this.group.add(item.group);
  }

  remove(seg: Segment): void {
    const item = this.live.get(seg);
    if (!item) return;
    this.followers.remove(seg);
    this.live.delete(seg);
    this.group.remove(item.group);
    for (const ribbon of item.ribbons) {
      this.group.remove(ribbon.mesh);
      ribbon.course = null;
      ribbon.height = FLAT;
      this.ribbons.release(ribbon);
    }
    item.ribbons.length = 0;
    item.seg = null;
    this.pools[item.kind].release(item);
  }

  /**
   * Refait les rubans (route, rivière) des pièces posées qui touchent les abscisses [s0, s1], sur
   * le sol du moment : une gare connue après eux change le sol à ses abords (0.7 D3, la route
   * coupée au passage à niveau).
   */
  refreshNear(s0: number, s1: number): void {
    for (const [seg, item] of this.live) {
      if (seg.startS + seg.length < s0 || seg.startS > s1) continue;
      for (const r of item.ribbons) {
        if (r.course) fillRibbon(r.mesh.geometry, r.course, r.anchorX, r.anchorZ, r.height);
      }
    }
  }

  onOriginShift(): void {
    for (const item of this.live.values()) {
      this.place(item);
      for (const ribbon of item.ribbons) this.placeRibbon(ribbon);
    }
  }

  /** Rubans posés (debug et tests). */
  get ribbonCount(): number {
    return this.ribbons.activeCount;
  }

  /** Distance de la loco au passage à niveau dont les feux clignotent (m), ou `null`. */
  get closedCrossingDistance(): number | null {
    return this.closedDistance;
  }

  /** `camera` en coordonnées de rendu ; `front`/`tail` : abscisses du train. */
  update(dt: number, front: number, tail: number, reversing: boolean, camera: Vector3): void {
    this.closedDistance = null;
    for (const item of this.live.values()) {
      const seg = item.seg as Segment;
      if (item.kind === 'crossing') {
        const closed = barrierClosed(front, tail, seg.startS, seg.length, reversing);
        if (closed) {
          const d = Math.max(0, seg.startS - front, front - (seg.startS + seg.length));
          if (this.closedDistance === null || d < this.closedDistance) this.closedDistance = d;
        }
        const target = closed ? 0 : BARRIER_OPEN;
        const step = BARRIER_SPEED * dt;
        item.angle += Math.max(-step, Math.min(step, target - item.angle));
        this.applyArms(item);
        item.blink = closed ? (item.blink + dt) % (2 * BLINK_SECONDS) : 0;
        item.lights?.color.copy(closed && item.blink < BLINK_SECONDS ? LIGHT_ON : LIGHT_OFF);
      } else if (item.kind === 'tunnel') {
        const dx = camera.x - item.group.position.x;
        const dz = camera.z - item.group.position.z;
        const h = seg.start.heading;
        const u = dx * Math.cos(h) - dz * Math.sin(h);
        const lateral = dx * Math.sin(h) + dz * Math.cos(h);
        // Effacée si la caméra y entre, ou tant que le train y passe (on le voit, lampes
        // comprises) : la caméra de poursuite est juste au-dessus de la butte.
        const trainInside = front > seg.startS && tail < seg.startS + seg.length;
        const inside = trainInside || cameraInMound(u, lateral, camera.y - seg.y0, seg.length);
        const target = inside ? MOUND_FADED : 1;
        item.opacity += (target - item.opacity) * (1 - Math.exp(-dt / MOUND_TAU));
        if (!inside && item.opacity > 0.995) item.opacity = 1;
        this.applyMound(item);
      }
    }
  }

  /** Debug : la prochaine pièce spéciale devant `front` (abscisse de début et type), ou null. */
  nextAhead(front: number): Segment | null {
    let best: Segment | null = null;
    for (const item of this.live.values()) {
      const seg = item.seg as Segment;
      if (seg.startS + seg.length >= front && (!best || seg.startS < best.startS)) best = seg;
    }
    return best;
  }

  /** Debug et tests : angle des barrières du passage à niveau qui commence en `startS`. */
  barrierAngle(startS: number): number {
    return this.find(startS)?.angle ?? NaN;
  }

  /** Debug et tests : butte du tunnel qui commence en `startS`. */
  moundOf(startS: number): TunnelMound | null {
    const item = this.find(startS);
    return item?.moundMesh ? item.moundKind : null;
  }

  /** Debug et tests : opacité de la butte du tunnel qui commence en `startS`. */
  moundOpacity(startS: number): number {
    return this.find(startS)?.opacity ?? NaN;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const item of this.live.values()) {
      for (const ribbon of item.ribbons) ribbon.mesh.geometry.dispose();
    }
    this.roadMaterial.dispose();
    this.waterMaterial.dispose();
    for (const item of this.live.values()) {
      item.lights?.dispose();
      item.mound?.dispose();
    }
    this.live.clear();
    this.group.clear();
  }

  private find(startS: number): Item | undefined {
    for (const item of this.live.values()) if (item.seg?.startS === startS) return item;
    return undefined;
  }

  private item(
    kind: FeatureKind,
    parts: BufferGeometry[],
    moundGeometry: BufferGeometry | null = null,
    armGeometry: BufferGeometry | null = null,
    lightsGeometry: BufferGeometry | null = null,
  ): Item {
    const group = new Group();
    group.name = `feature:${kind}`;
    for (const g of parts) {
      const mesh = new Mesh(g, this.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    let mound: MeshStandardMaterial | null = null;
    let moundMesh: Mesh<BufferGeometry, Material> | null = null;
    if (moundGeometry) {
      mound = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
      // Les bougies du gâteau (Bonbons) s'allument la nuit, comme les fenêtres.
      addNightGlow(mound);
      moundMesh = new Mesh(moundGeometry, mound as Material);
      moundMesh.castShadow = true;
      moundMesh.receiveShadow = true;
      group.add(moundMesh);
    }
    const arms: Group[] = [];
    if (armGeometry) {
      CROSSING_POSTS.forEach(([x, z], i) => {
        const pivot = new Group();
        pivot.position.set(x, BARRIER_PIVOT_Y, z);
        pivot.rotation.y = i === 0 ? 0 : Math.PI;
        const arm = new Mesh(armGeometry, this.material);
        arm.castShadow = true;
        pivot.add(arm);
        arms.push(pivot);
        group.add(pivot);
      });
    }
    let lights: MeshBasicMaterial | null = null;
    if (lightsGeometry) {
      lights = new MeshBasicMaterial({ color: LIGHT_OFF.clone() });
      group.add(new Mesh(lightsGeometry, lights));
    }
    return {
      kind,
      group,
      arms,
      lights,
      mound,
      moundMesh,
      moundKind: 'grass',
      seg: null,
      ribbons: [],
      angle: BARRIER_OPEN,
      opacity: 1,
      blink: 0,
    };
  }

  private applyArms(item: Item): void {
    for (const pivot of item.arms) pivot.rotation.z = item.angle;
  }

  private applyMound(item: Item): void {
    const m = item.mound;
    if (!m) return;
    const faded = item.opacity < 1;
    if (m.transparent !== faded) {
      m.transparent = faded;
      m.depthWrite = !faded;
      m.needsUpdate = true;
    }
    m.opacity = item.opacity;
  }

  private placeRibbon(ribbon: Ribbon): void {
    ribbon.mesh.position.set(
      this.origin.toRenderX(ribbon.anchorX),
      0,
      this.origin.toRenderZ(ribbon.anchorZ),
    );
    ribbon.mesh.updateMatrix();
  }

  private place(item: Item): void {
    const seg = item.seg as Segment;
    item.group.position.set(
      this.origin.toRenderX(seg.start.x),
      seg.y0,
      this.origin.toRenderZ(seg.start.z),
    );
    item.group.rotation.set(0, seg.start.heading, 0);
    // Le port est dessiné la mer à droite : retourné quand elle est à gauche.
    item.group.scale.z = item.kind === 'harbour' ? harbourWaterSide(seg) : 1;
  }
}
