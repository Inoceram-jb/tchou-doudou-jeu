import type { Agent } from '../life/Agent';
import type { AgentKind } from '../life/agentKinds';

/**
 * Les bêtes du pré auxquelles le wagon bétail répond (addendum 0.3 §8) ; les chèvres du troupeau
 * de montagne aussi (17 novembre 2026).
 */
export const CATTLE_FRIENDS: readonly AgentKind[] = ['cow', 'sheep', 'goat'];

/** « Près du wagon » (m) : les bêtes restent à 10 m au moins de la voie, souvent de 12 à 30 m. */
export const CATTLE_REACH = 18;

const isFriend = (kind: AgentKind): boolean => CATTLE_FRIENDS.includes(kind);

/** La bête du pré la plus proche de (x, z), à portée, qui peut saluer le wagon ; sinon `null`. */
export function nearestBeast(
  agents: Iterable<{ readonly agent: Agent }>,
  x: number,
  z: number,
  reach = CATTLE_REACH,
): Agent | null {
  let best: Agent | null = null;
  let bestD = reach;
  for (const { agent } of agents) {
    if (!isFriend(agent.kind) || !agent.pose.visible) continue;
    const s = agent.state;
    if (s !== 'idle' && s !== 'wander' && s !== 'return') continue;
    const d = Math.hypot(agent.pose.x - x, agent.pose.z - z);
    if (d <= bestD) {
      best = agent;
      bestD = d;
    }
  }
  return best;
}

/** Au sifflet : une vache, un mouton ou une chèvre a-t-elle réagi (le wagon lui répond) ? */
export function beastsHeard(reactions: readonly { readonly kind: AgentKind }[]): boolean {
  return reactions.some((r) => isFriend(r.kind));
}
