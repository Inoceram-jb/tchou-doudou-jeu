import type { LiveAgent } from './AgentCrowd';

/** Où monte un « Zzz » (coordonnées absolues). */
export interface ZzzSpot {
  x: number;
  y: number;
  z: number;
}

/** Départ du « Zzz » au-dessus du sol des bêtes couchées (m). */
export const ZZZ_HEIGHT = 1.6;

/**
 * « Zzz » des troupeaux endormis (addendum 0.2, V4) : un seul par troupeau dont des bêtes
 * dorment couchées (vache, mouton, cerf, chèvre), au-dessus de leur centre ; une bête seule
 * compte comme un troupeau. Rien pour le hibou (il veille) ni pour les espèces qui rentrent
 * la nuit. Remplit `out` (sans allouer) et renvoie le nombre de « Zzz ». Les bêtes d'un
 * troupeau se suivent dans `agents` (`AgentCrowd`) : un troupeau = une suite d'agents.
 */
export function sleepingHerds(agents: Iterable<LiveAgent>, out: ZzzSpot[]): number {
  let n = 0;
  let herd = -1;
  let count = 0;
  let sx = 0;
  let sz = 0;
  let top = 0;
  for (const live of agents) {
    const a = live.agent;
    if (a.state !== 'sleep' || a.info.sleep !== 'lieDown') continue;
    if (live.herd !== herd) {
      n = put(out, n, count, sx, sz, top);
      herd = live.herd;
      count = 0;
      sx = 0;
      sz = 0;
      top = Number.NEGATIVE_INFINITY;
    }
    count++;
    sx += a.pose.x;
    sz += a.pose.z;
    top = Math.max(top, live.y);
  }
  return put(out, n, count, sx, sz, top);
}

/** Range le troupeau qui finit (`count` bêtes) en `out[n]` ; renvoie le nombre de « Zzz ». */
function put(out: ZzzSpot[], n: number, count: number, sx: number, sz: number, top: number) {
  if (count === 0 || n >= out.length) return n;
  const spot = out[n] as ZzzSpot;
  spot.x = sx / count;
  spot.z = sz / count;
  spot.y = top + ZZZ_HEIGHT;
  return n + 1;
}
