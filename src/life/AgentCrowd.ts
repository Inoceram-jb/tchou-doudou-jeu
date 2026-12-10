import { createRng } from '../core/Rng';
import { SEA_Y } from '../world/sea';
import { Agent } from './Agent';
import { AGENT_INFO, type AgentKind } from './agentKinds';
import type { AgentSpawn } from './population';

/** Plafond d'agents vivants (GDD §16 : budget de rendu et de logique). */
export const MAX_AGENTS = 260;
/** On relit la hauteur du terrain quand l'agent a bougé de plus de… (m). */
const RESAMPLE = 0.75;

export interface LiveAgent {
  readonly agent: Agent;
  /** Hauteur du sol sous l'agent, de son perchoir, ou de l'eau (absolue). */
  y: number;
  /** Perché sur le décor (hibou) ou à flot (bateau) : sa hauteur ne suit pas le terrain. */
  readonly fixedY: boolean;
  /** Graine (couleur des vêtements, etc.). */
  readonly seed: number;
  /**
   * Son troupeau (ou sa nuée), unique dans la foule ; les bêtes d'un troupeau se suivent dans
   * `agents()` (posées ensemble, `population`).
   */
  readonly herd: number;
  sampledX: number;
  sampledZ: number;
}

export interface AgentReaction {
  readonly kind: AgentKind;
  readonly x: number;
  readonly z: number;
}

/**
 * Les agents vivants (GDD §6.1), rangés par chunk : ils apparaissent et disparaissent avec
 * leur chunk. Fait avancer leurs machines à états, leur transmet la nuit et le sifflet, et
 * suit la hauteur du terrain sous eux.
 */
export class AgentCrowd {
  private readonly byKey = new Map<string, LiveAgent[]>();
  private total = 0;
  /** Premier numéro de troupeau libre (chaque lot numérote les siens à partir de 0). */
  private nextHerd = 0;

  constructor(private readonly heightAt: (x: number, z: number) => number) {}

  get count(): number {
    return this.total;
  }

  add(key: string, spawns: readonly AgentSpawn[]): void {
    if (this.byKey.has(key)) return;
    const list: LiveAgent[] = [];
    const firstHerd = this.nextHerd;
    for (const s of spawns) {
      if (this.total >= MAX_AGENTS) break;
      const agent = new Agent(s.kind, s.x, s.z, createRng(s.seed), s.heading);
      const herd = firstHerd + (s.herd ?? 0);
      // À flot (bateau) ou en vol (mouette) : comptés depuis la surface de la mer, non le fond.
      const afloat =
        AGENT_INFO[s.kind].habitat !== undefined && AGENT_INFO[s.kind].habitat !== 'land';
      list.push({
        agent,
        y: afloat ? SEA_Y : (s.y ?? this.heightAt(s.x, s.z)),
        fixedY: afloat || s.y !== undefined,
        seed: s.seed,
        herd,
        sampledX: s.x,
        sampledZ: s.z,
      });
      this.nextHerd = Math.max(this.nextHerd, herd + 1);
      this.total++;
    }
    this.byKey.set(key, list);
  }

  remove(key: string): void {
    const list = this.byKey.get(key);
    if (!list) return;
    this.total -= list.length;
    this.byKey.delete(key);
  }

  /** Les agents d'un lot (ex. un troupeau d'événement). */
  agentsOf(key: string): readonly LiveAgent[] {
    return this.byKey.get(key) ?? [];
  }

  *agents(): IterableIterator<LiveAgent> {
    for (const list of this.byKey.values()) yield* list;
  }

  update(dt: number, night: boolean): void {
    for (const list of this.byKey.values()) {
      for (const live of list) {
        const a = live.agent;
        a.setNight(night);
        a.update(dt);
        const p = a.pose;
        if (live.fixedY) continue;
        if (Math.abs(p.x - live.sampledX) + Math.abs(p.z - live.sampledZ) > RESAMPLE) {
          live.y = this.heightAt(p.x, p.z);
          live.sampledX = p.x;
          live.sampledZ = p.z;
        }
      }
    }
  }

  /** Coup de sifflet : qui a réagi (pour les cris, GDD §6.2). */
  whistle(x: number, z: number, trackHeading: number): AgentReaction[] {
    const out: AgentReaction[] = [];
    for (const live of this.agents()) {
      if (live.agent.whistle(x, z, trackHeading)) {
        out.push({ kind: live.agent.kind, x: live.agent.pose.x, z: live.agent.pose.z });
      }
    }
    return out;
  }
}
