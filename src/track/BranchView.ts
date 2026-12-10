import {
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  type BufferGeometry,
  type Material,
} from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { Pool } from '../core/Pool';
import {
  createArchGeometry,
  createEndMoundGeometry,
  createLeverBaseGeometry,
  createLeverHandleGeometry,
  createSignGeometry,
} from '../models/junctionProps';
import { PALETTE, type BaseColor } from '../models/palette';
import { emojiTexture } from '../ui/emojiTexture';
import { BIOME_DEFS } from '../world/biomes';
import type { BiomeId } from '../world/biomeIds';
import type { Junction, Side } from './Junction';
import { newPose, type Pose2, type Segment } from './segments';
import { BATCH_SIZE } from './TrackStreamer';
import { createTrackGeometry, fillTrackGeometry, TRACK_TOP_Y } from './trackMesh';

const MAX_RINGS_PER_BATCH = 140;
const FADE_SECONDS = 1.2;
const GROW_SECONDS = 1.2;
/** La branche abandonnée est recyclée quand le train est assez loin après la pointe. */
const RECYCLE_AFTER = 250;
const LEVER_TILT = 0.5;

type TrackMesh = Mesh<BufferGeometry, Material>;

interface LiveJunction {
  readonly junction: Junction;
  readonly root: Group;
  readonly meshes: Record<Side, TrackMesh[]>;
  readonly handle: Group;
  leverTarget: number;
  chosen: Side | null;
  fading: TrackMesh[];
  fade: number;
  mound: Mesh | null;
  grow: number;
  stub: readonly Segment[];
}

/**
 * Rendu des aiguillages : les deux branches prévisualisées, les arches colorées, les
 * panneaux-icônes de destination et le levier. Au verrou, la branche choisie passe à la
 * `TrackView` (même géométrie, sans saut) ; l'autre garde son premier tronçon, efface le
 * reste en fondu et se termine par une butte fleurie qui pousse en douceur.
 */
export class BranchView {
  readonly group = new Group();
  private readonly pool: Pool<TrackMesh>;
  private readonly live = new Map<number, LiveJunction>();
  /** Voie arc-en-ciel (surprise) : les prochaines branches aussi. */
  rainbow = false;
  private readonly fadeMaterial: MeshStandardMaterial;
  private readonly archMaterials = new Map<BaseColor, MeshStandardMaterial>();
  private readonly iconMaterials = new Map<BiomeId, MeshBasicMaterial>();
  private readonly arch = createArchGeometry();
  private readonly sign = createSignGeometry();
  private readonly leverBase = createLeverBaseGeometry();
  private readonly leverHandle = createLeverHandleGeometry();
  private readonly mound = createEndMoundGeometry();
  private readonly icon = new PlaneGeometry(1.5, 1.5);

  constructor(
    private readonly material: MeshStandardMaterial,
    private readonly origin: FloatingOrigin,
    private readonly onRecycle: (junctionId: number) => void = () => {},
  ) {
    this.group.name = 'junctions';
    this.pool = new Pool(() => {
      const mesh = new Mesh(createTrackGeometry(MAX_RINGS_PER_BATCH), material as Material);
      mesh.receiveShadow = true;
      return mesh;
    });
    this.fadeMaterial = material.clone();
    this.fadeMaterial.transparent = true;
  }

  /** Voies d'aiguillage visibles (pour que le décor ne s'y pose jamais). */
  knownSegments(): (readonly Segment[])[] {
    const lists: (readonly Segment[])[] = [];
    for (const lj of this.live.values()) {
      if (lj.chosen === null) {
        lists.push(lj.junction.branches.left.segments, lj.junction.branches.right.segments);
      } else {
        lists.push(lj.stub);
      }
    }
    return lists;
  }

  add(junction: Junction): void {
    const root = new Group();
    root.name = `junction:${junction.id}`;
    const meshes: Record<Side, TrackMesh[]> = { left: [], right: [] };
    for (const side of ['left', 'right'] as const) {
      const branch = junction.branches[side];
      let startS = junction.s;
      for (let i = 0; i < branch.segments.length; i += BATCH_SIZE) {
        const batch = branch.segments.slice(i, i + BATCH_SIZE);
        const mesh = this.pool.acquire();
        mesh.material = this.material;
        const first = batch[0] as Segment;
        fillTrackGeometry(mesh.geometry, batch, first.start.x, first.start.z, startS, this.rainbow);
        // Sommets en hauteur absolue : on annule la hauteur du groupe de l'aiguillage.
        mesh.position.set(
          first.start.x - junction.pose.x,
          -junction.y,
          first.start.z - junction.pose.z,
        );
        root.add(mesh);
        meshes[side].push(mesh);
        for (const seg of batch) startS += seg.length;
      }
      this.addBranchProps(root, junction, side);
    }
    const handle = this.addLever(root, junction);
    const live: LiveJunction = {
      junction,
      root,
      meshes,
      handle,
      leverTarget: 0,
      chosen: null,
      fading: [],
      fade: 0,
      mound: null,
      grow: 0,
      stub: [],
    };
    this.live.set(junction.id, live);
    this.place(live);
    this.group.add(root);
  }

  select(id: number, side: Side): void {
    const live = this.live.get(id);
    if (live) live.leverTarget = side === 'left' ? -LEVER_TILT : LEVER_TILT;
  }

  resolve(id: number, chosen: Side): void {
    const live = this.live.get(id);
    if (!live) return;
    this.select(id, chosen);
    live.chosen = chosen;
    // La branche choisie est désormais dessinée par la TrackView, à l'identique.
    for (const mesh of live.meshes[chosen]) this.release(mesh);
    live.meshes[chosen] = [];
    const other: Side = chosen === 'left' ? 'right' : 'left';
    const [stubMesh, ...rest] = live.meshes[other];
    live.meshes[other] = stubMesh ? [stubMesh] : [];
    live.fading = rest;
    live.fade = 1;
    for (const mesh of rest) mesh.material = this.fadeMaterial;
    this.fadeMaterial.opacity = 1;
    live.stub = live.junction.branches[other].segments.slice(0, BATCH_SIZE);
    const last = live.stub.at(-1);
    if (last) {
      const mound = new Mesh(this.mound, this.material);
      mound.position.set(
        last.end.x + Math.cos(last.end.heading) * 1.5 - live.junction.pose.x,
        last.y1 - live.junction.y,
        last.end.z - Math.sin(last.end.heading) * 1.5 - live.junction.pose.z,
      );
      mound.scale.setScalar(0.001);
      mound.castShadow = true;
      live.root.add(mound);
      live.mound = mound;
      live.grow = 0;
    }
  }

  update(dt: number, trainS: number): void {
    for (const [id, live] of this.live) {
      const lever = live.handle;
      lever.rotation.x += (live.leverTarget - lever.rotation.x) * (1 - Math.exp(-dt * 10));
      if (live.fading.length > 0) {
        live.fade = Math.max(0, live.fade - dt / FADE_SECONDS);
        this.fadeMaterial.opacity = live.fade;
        if (live.fade === 0) {
          for (const mesh of live.fading) this.release(mesh);
          live.fading = [];
        }
      }
      if (live.mound && live.grow < 1) {
        live.grow = Math.min(1, live.grow + dt / GROW_SECONDS);
        live.mound.scale.setScalar(Math.max(0.001, easeOutBack(live.grow)));
      }
      if (live.chosen !== null && trainS > live.junction.s + RECYCLE_AFTER) this.remove(id);
    }
  }

  onOriginShift(): void {
    for (const live of this.live.values()) this.place(live);
  }

  dispose(): void {
    for (const id of [...this.live.keys()]) this.remove(id);
    for (const g of [this.arch, this.sign, this.leverBase, this.leverHandle, this.mound, this.icon])
      g.dispose();
    this.fadeMaterial.dispose();
    for (const m of this.archMaterials.values()) m.dispose();
    for (const m of this.iconMaterials.values()) m.dispose();
    this.group.clear();
  }

  /** Fin de session : l'aiguillage en attente disparaît avec ses deux branches. */
  discard(id: number): void {
    this.remove(id);
  }

  private remove(id: number): void {
    const live = this.live.get(id);
    if (!live) return;
    for (const mesh of [...live.meshes.left, ...live.meshes.right, ...live.fading])
      this.release(mesh);
    this.group.remove(live.root);
    live.root.clear();
    this.live.delete(id);
    this.onRecycle(id);
  }

  private release(mesh: TrackMesh): void {
    mesh.removeFromParent();
    mesh.material = this.material;
    this.pool.release(mesh);
  }

  private place(live: LiveJunction): void {
    live.root.position.set(
      this.origin.toRenderX(live.junction.pose.x),
      live.junction.y,
      this.origin.toRenderZ(live.junction.pose.z),
    );
  }

  /** Arche colorée et panneau-icône de destination à l'entrée de la branche. */
  private addBranchProps(root: Group, junction: Junction, side: Side): void {
    const branch = junction.branches[side];
    const archPose = sampleBranch(branch.segments, 10, newPose());
    const arch = new Mesh(this.arch, this.archMaterial(branch.color));
    const archY = branchHeight(branch.segments, 10) - junction.y;
    this.putAt(arch, archPose, junction, 0, TRACK_TOP_Y + archY);
    arch.castShadow = true;
    root.add(arch);

    const signPose = sampleBranch(branch.segments, 6, newPose());
    const outward = side === 'left' ? 2.7 : -2.7;
    const sign = new Group();
    sign.add(new Mesh(this.sign, this.material));
    const icon = new Mesh(this.icon, this.iconMaterial(branch.biome));
    icon.position.set(-0.07, 2.9, 0);
    icon.rotation.y = -Math.PI / 2;
    sign.add(icon);
    this.putAt(sign, signPose, junction, outward, branchHeight(branch.segments, 6) - junction.y);
    root.add(sign);
  }

  private addLever(root: Group, junction: Junction): Group {
    const lever = new Group();
    lever.add(new Mesh(this.leverBase, this.material));
    const handle = new Group();
    handle.position.y = 0.4;
    handle.add(new Mesh(this.leverHandle, this.material));
    lever.add(handle);
    this.putAt(lever, junction.pose, junction, -2.6, 0);
    root.add(lever);
    return handle;
  }

  /** Place un objet sur une pose de voie, décalé latéralement (positif = à gauche). */
  private putAt(
    obj: Group | Mesh,
    p: Readonly<Pose2>,
    junction: Junction,
    lateral: number,
    y: number,
  ): void {
    obj.position.set(
      p.x - Math.sin(p.heading) * lateral - junction.pose.x,
      y,
      p.z - Math.cos(p.heading) * lateral - junction.pose.z,
    );
    obj.rotation.y = p.heading;
  }

  private archMaterial(color: BaseColor): MeshStandardMaterial {
    let m = this.archMaterials.get(color);
    if (!m) {
      m = new MeshStandardMaterial({
        color: PALETTE[color],
        map: this.material.map,
        vertexColors: true,
        roughness: 0.55,
      });
      this.archMaterials.set(color, m);
    }
    return m;
  }

  private iconMaterial(biome: BiomeId): MeshBasicMaterial {
    let m = this.iconMaterials.get(biome);
    if (!m) {
      m = new MeshBasicMaterial({ map: emojiTexture(BIOME_DEFS[biome].icon), transparent: true });
      this.iconMaterials.set(biome, m);
    }
    return m;
  }
}

function sampleBranch(segments: readonly Segment[], s: number, out: Pose2): Pose2 {
  let rest = s;
  for (const seg of segments) {
    if (rest <= seg.length) return seg.sample(rest, out);
    rest -= seg.length;
  }
  const last = segments.at(-1);
  return last ? last.sample(last.length, out) : out;
}

function branchHeight(segments: readonly Segment[], s: number): number {
  let rest = s;
  for (const seg of segments) {
    if (rest <= seg.length) return seg.heightAt(rest);
    rest -= seg.length;
  }
  return segments.at(-1)?.y1 ?? 0;
}

function easeOutBack(t: number): number {
  const c = 1.70158;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
}
