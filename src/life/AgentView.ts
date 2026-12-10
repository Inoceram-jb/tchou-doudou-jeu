import {
  Color,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type Camera,
  type Material,
} from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { createAnimalGeometry } from '../models/animals';
import { BASE_COLORS, PALETTE } from '../models/palette';
import type { AgentCrowd, LiveAgent } from './AgentCrowd';
import { AGENT_INFO, AGENT_KINDS, type AgentKind } from './agentKinds';
import { MAX_AGENTS } from './AgentCrowd';
import { HerdZzzView } from './HerdZzzView';
import { UmbrellaView } from './UmbrellaView';
import { carriesUmbrella } from './umbrellas';

/**
 * Espèces habillées : la couleur d'instance teint les vêtements (blancs dans le modèle), ou la
 * coque du bateau.
 */
const DRESSED: ReadonlySet<AgentKind> = new Set(['pedestrian', 'child', 'farmer', 'boat']);
/** À flot : ils se balancent doucement sur l'eau (roulis, tangage, houle), chacun à son rythme. */
const AFLOAT: ReadonlySet<AgentKind> = new Set(
  AGENT_KINDS.filter((k) => AGENT_INFO[k].habitat === 'water'),
);
const SHIRTS = BASE_COLORS.map((c) => new Color(PALETTE[c]));
/** Les oursons en gomme (blancs dans le modèle) : rouge, orange, jaune, vert, rose. */
const GUMMIES = ['#F2475E', '#FF9A3C', '#FFD23F', '#5CCB4E', '#FF8CC6'].map((c) => new Color(c));
/** Couleurs d'instance par espèce (absent : blanc, la couleur du modèle). */
const TINTS: ReadonlyMap<AgentKind, readonly Color[]> = new Map([
  ...[...DRESSED].map((kind) => [kind, SHIRTS] as const),
  ['gummyBear', GUMMIES] as const,
]);
const WHITE = new Color(1, 1, 1);
/** Monde-jouet : agents un peu plus grands que nature, lisibles depuis la caméra du train. */
export const AGENT_SCALE = 1.35;

const m = new Matrix4();
const pos = new Vector3();
const rot = new Quaternion();
const euler = new Euler(0, 0, 0, 'YZX');
const scale = new Vector3();

/**
 * Rendu des agents (GDD §6.1) : un `InstancedMesh` par espèce, matrices réécrites à chaque
 * image depuis les poses (animations procédurales : élévation, tangage, roulis, écrasement),
 * et les « Zzz » des troupeaux endormis (un maillage de plus).
 */
export class AgentView {
  readonly group = new Group();
  private readonly zzz = new HerdZzzView();
  /** Parapluies des piétons et des enfants sous l'averse (un maillage de plus). */
  private readonly umbrellas: UmbrellaView;
  private readonly meshes = new Map<AgentKind, InstancedMesh>();
  private readonly counts = new Map<AgentKind, number>();
  /** Agent affiché à chaque instance (lancer de rayon du copilote). */
  private readonly shown = new Map<AgentKind, LiveAgent[]>();
  /** Horloge de la houle (s). */
  private swell = 0;

  /** `dressed` : matériau des personnages, dont la couleur d'instance ne teint que les vêtements. */
  constructor(
    material: Material,
    private readonly origin: FloatingOrigin,
    dressed: Material = material,
  ) {
    this.group.name = 'agents';
    for (const kind of AGENT_KINDS) {
      const look = DRESSED.has(kind) ? dressed : material;
      const mesh = new InstancedMesh(createAnimalGeometry(kind), look, MAX_AGENTS);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.name = `agents:${kind}`;
      this.meshes.set(kind, mesh);
      this.shown.set(kind, []);
      this.group.add(mesh);
    }
    this.umbrellas = new UmbrellaView(material);
    this.group.add(this.zzz.mesh, this.umbrellas.mesh);
  }

  /** Parapluies affichés (debug, e2e). */
  get umbrellaCount(): number {
    return this.umbrellas.liveCount;
  }

  /**
   * `camera` : les « Zzz » se tournent vers elle (déjà placée pour cette image) ; `raining` :
   * l'averse tombe, les piétons et les enfants ouvrent leur parapluie.
   */
  update(crowd: AgentCrowd, dt: number, camera: Camera, raining = false): void {
    this.zzz.update(dt, crowd.agents(), this.origin, camera);
    const umbrellas = this.umbrellas.begin(dt, raining);
    for (const kind of AGENT_KINDS) this.counts.set(kind, 0);
    this.swell += dt;
    for (const live of crowd.agents()) {
      const a = live.agent;
      const p = a.pose;
      if (!p.visible) continue;
      const mesh = this.meshes.get(a.kind) as InstancedMesh;
      const i = this.counts.get(a.kind) as number;
      // La houle (rien sur la terre ferme) : chacun à son rythme, selon sa graine.
      const swell = AFLOAT.has(a.kind) ? 1 : 0;
      const t = this.swell + (live.seed % 97);
      pos.set(
        this.origin.toRenderX(p.x),
        live.y + p.lift * AGENT_SCALE + swell * 0.06 * Math.sin(t * 1.1),
        this.origin.toRenderZ(p.z),
      );
      euler.set(
        p.roll + swell * 0.07 * Math.sin(t * 1.6),
        p.heading,
        p.pitch + swell * 0.035 * Math.sin(t * 1.3),
        'YZX',
      );
      rot.setFromEuler(euler);
      scale.set(AGENT_SCALE, p.squash * AGENT_SCALE, AGENT_SCALE);
      mesh.setMatrixAt(i, m.compose(pos, rot, scale));
      if (umbrellas && carriesUmbrella(a.kind)) this.umbrellas.add(a.kind, live.seed, m);
      const tints = TINTS.get(a.kind);
      mesh.setColorAt(i, tints ? (tints[live.seed % tints.length] as Color) : WHITE);
      (this.shown.get(a.kind) as LiveAgent[])[i] = live;
      this.counts.set(a.kind, i + 1);
    }
    for (const [kind, mesh] of this.meshes) {
      mesh.count = this.counts.get(kind) as number;
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.umbrellas.end();
  }

  /**
   * Maillages à tester au clic du copilote. Three garde la sphère englobante d'un
   * `InstancedMesh` calculée une fois : on la recalcule (les agents bougent).
   */
  pickables(): InstancedMesh[] {
    const out: InstancedMesh[] = [];
    for (const mesh of this.meshes.values()) {
      if (mesh.count === 0) continue;
      mesh.computeBoundingSphere();
      out.push(mesh);
    }
    return out;
  }

  /** L'agent affiché à cette instance de ce maillage, s'il en est un. */
  agentAt(mesh: object, instanceId: number): LiveAgent | null {
    for (const [kind, m] of this.meshes) {
      if (m !== mesh || instanceId >= m.count) continue;
      return this.shown.get(kind)?.[instanceId] ?? null;
    }
    return null;
  }

  /** Nombre d'agents affichés (debug). */
  get visibleCount(): number {
    let n = 0;
    for (const c of this.counts.values()) n += c;
    return n;
  }

  /** Debug et e2e : agents affichés de chaque espèce présente (`shown:camel`…). */
  stats(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [kind, n] of this.counts) if (n > 0) out[`shown:${kind}`] = n;
    return out;
  }

  dispose(): void {
    this.zzz.dispose();
    this.umbrellas.dispose();
    for (const mesh of this.meshes.values()) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.group.clear();
  }
}
