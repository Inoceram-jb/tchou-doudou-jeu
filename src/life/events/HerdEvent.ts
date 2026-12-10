import { BIOME_DEFS } from '../../world/biomes';
import { AGENT_INFO, type AgentKind } from '../agentKinds';
import type { StageKit, TrainFrame } from './StageKit';

const HERD_SECONDS = 45;
const HERD = { ahead: 110, side: 16, count: 6, gap: 2.2, walk: 26 };
/**
 * Autres distances devant le train, essayées dans l'ordre (de chaque côté) quand la traversée
 * passerait dans l'eau : en mer, les moutons allaient sur le fond (0.4.1 B4).
 */
const AHEADS = [HERD.ahead, 80, 140, 60, 170] as const;
/** Part de la traversée : entière, puis courte (une île en mer). */
const WALKS = [0.9, 0.35] as const;
/**
 * Le pas du troupeau, celui des vaches (m/s) : chiens et cerfs, plus vifs, ne filent plus loin
 * de la voie avant le passage du train (0.4.1 B4).
 */
const PACE = AGENT_INFO.cow.speed * 1.6;
/** Points vérifiés sur le trajet de chaque bête, départ et arrivée compris. */
const CHECKS = 4;

/** Directions autour de l'arrivée, où la bête flânera. */
const AROUND = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Départ et arrivée de chaque bête du troupeau (x, z), dans un tampon réutilisé. */
const route = new Float64Array(HERD.count * 4);

/** Troupeau (GDD §6.3) : l'espèce du biome (`herdKind`) ; un seul à la fois. */
export class HerdEvent {
  private herd: { key: string; t: number } | null = null;
  private herdCount = 0;

  constructor(private readonly kit: StageKit) {}

  /** Un troupeau traverse. */
  get active(): boolean {
    return this.herd !== null;
  }

  /** Faux si un troupeau passe déjà, ou s'il n'a nulle part où traverser au sec. */
  start(side: 1 | -1): boolean {
    if (this.herd) return false;
    const frame = this.kit.frame();
    const kind = BIOME_DEFS[this.kit.world.biome()].herdKind;
    const roam = AGENT_INFO[kind].roam;
    for (const walk of WALKS) {
      for (const s of [side, side === 1 ? -1 : 1] as const) {
        for (const ahead of AHEADS) {
          plan(frame, ahead, s, walk);
          if (this.dry(roam)) {
            this.place(kind);
            return true;
          }
        }
      }
    }
    return false;
  }

  update(dt: number): void {
    if (!this.herd) return;
    this.herd.t += dt;
    if (this.herd.t >= HERD_SECONDS) {
      this.kit.world.crowd.remove(this.herd.key);
      this.herd = null;
    }
  }

  /**
   * Aucune bête du plan (`route`) ne part, ne passe ni n'arrive dans l'eau, ni n'y flâne
   * ensuite (rayon `roam` autour de l'arrivée).
   */
  private dry(roam: number): boolean {
    const world = this.kit.world;
    for (let i = 0; i < HERD.count; i++) {
      const x0 = route[i * 4]!;
      const z0 = route[i * 4 + 1]!;
      const x1 = route[i * 4 + 2]!;
      const z1 = route[i * 4 + 3]!;
      for (let k = 0; k < CHECKS; k++) {
        const t = k / (CHECKS - 1);
        if (world.isWater(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false;
      }
      for (const [dx, dz] of AROUND) {
        if (world.isWater(x1 + dx * roam, z1 + dz * roam)) return false;
      }
    }
    return true;
  }

  /** Pose le troupeau du plan : il traverse le pré en file, en s'éloignant de la voie. */
  private place(kind: AgentKind): void {
    const world = this.kit.world;
    const key = `herd:${this.herdCount++}`;
    world.crowd.add(
      key,
      Array.from({ length: HERD.count }, (_, i) => ({
        kind,
        x: route[i * 4]!,
        z: route[i * 4 + 1]!,
        seed: 1000 + this.herdCount * 31 + i,
      })),
    );
    world.crowd.agentsOf(key).forEach((live, i) => {
      live.agent.travel(route[i * 4 + 2]!, route[i * 4 + 3]!, PACE);
    });
    this.herd = { key, t: 0 };
  }
}

/**
 * Le troupeau à `ahead` m devant le train, du côté `side`, en file ; il traverse de biais, vers
 * l'avant, la part `walk` du pré.
 */
function plan(f: TrainFrame, ahead: number, side: 1 | -1, walk: number): void {
  const { fx, fz, rx, rz } = f;
  const cx = f.x + fx * ahead + rx * side * HERD.side;
  const cz = f.z + fz * ahead + rz * side * HERD.side;
  const ax = (fx * 0.5 + rx * side) * HERD.walk * walk;
  const az = (fz * 0.5 + rz * side) * HERD.walk * walk;
  for (let i = 0; i < HERD.count; i++) {
    const bx = cx - fx * i * HERD.gap + rx * ((i % 2) - 0.5) * 2;
    const bz = cz - fz * i * HERD.gap + rz * ((i % 2) - 0.5) * 2;
    route.set([bx, bz, bx + ax, bz + az], i * 4);
  }
}
