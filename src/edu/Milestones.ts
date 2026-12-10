/** Une borne : son abscisse sur le chemin et son chiffre (1 à 10). */
export interface Milestone {
  readonly s: number;
  readonly n: number;
  announced: boolean;
}

/** Entre deux bornes (m) : ≈ 22 s au lièvre, 14 s au guépard. */
export const MILESTONE_SPACING = 180;
/** Écart minimal avec une pièce spéciale (tunnel, pont, gare…) ou un aiguillage (m). */
export const MILESTONE_CLEARANCE = 20;

/** Ce que la pose des bornes lit d'un segment de voie. */
interface SegmentLike {
  readonly length: number;
  readonly feature?: string;
}

/**
 * Panneaux-bornes au bord de la voie (GDD §10.2), de 1 à 10 en séquence puis on recommence.
 * Logique pure : posés au fil de la voie générée, jamais sur une pièce spéciale ni près d'un
 * aiguillage, annoncés une fois quand l'avant de la loco les dépasse.
 */
export class Milestones {
  readonly live: Milestone[] = [];
  private nextS: number;
  private nextN = 1;
  private known = Number.NEGATIVE_INFINITY;
  private readonly blocked: [number, number][] = [];

  constructor(firstS: number) {
    this.nextS = firstS;
  }

  /** Segment ajouté au bout du chemin (à l'abscisse `start`) : renvoie les bornes posées. */
  addSegment(seg: SegmentLike, start: number): Milestone[] {
    if (seg.feature) this.block(start, start + seg.length);
    this.known = start + seg.length;
    return this.placeUpTo(this.known - MILESTONE_CLEARANCE);
  }

  /** Zone interdite (pointe d'aiguillage, pièce spéciale) entre `a` et `b`. */
  block(a: number, b: number): void {
    this.blocked.push([a - MILESTONE_CLEARANCE, b + MILESTONE_CLEARANCE]);
  }

  /** Bornes que l'avant de la loco vient de dépasser (chacune une seule fois). */
  passed(front: number): Milestone[] {
    const out: Milestone[] = [];
    for (const m of this.live) {
      if (!m.announced && front >= m.s) {
        m.announced = true;
        out.push(m);
      }
    }
    return out;
  }

  /** Retire les bornes avant `minS` (historique recyclé) et les renvoie. */
  prune(minS: number): Milestone[] {
    const removed: Milestone[] = [];
    while (this.live.length > 0 && (this.live[0] as Milestone).s < minS) {
      removed.push(this.live.shift() as Milestone);
    }
    let i = 0;
    while (i < this.blocked.length && (this.blocked[i] as [number, number])[1] < minS) i++;
    this.blocked.splice(0, i);
    return removed;
  }

  /**
   * La voie est coupée en `s` (fin de session) : retire les bornes au-delà et les renvoie ;
   * la voie qui repartira de là reprendra leur compte.
   */
  cutAfter(s: number): Milestone[] {
    for (let i = this.blocked.length - 1; i >= 0; i--) {
      if ((this.blocked[i] as [number, number])[0] > s) this.blocked.splice(i, 1);
    }
    const i = this.live.findIndex((m) => m.s > s);
    if (i < 0) return [];
    const removed = this.live.splice(i);
    const first = removed[0] as Milestone;
    this.nextS = first.s;
    this.nextN = first.n;
    return removed;
  }

  private placeUpTo(limit: number): Milestone[] {
    const out: Milestone[] = [];
    while (this.nextS <= limit) {
      const zone = this.blocked.find(([a, b]) => this.nextS >= a && this.nextS <= b);
      if (zone) {
        this.nextS = zone[1] + 1e-6;
        continue;
      }
      const m: Milestone = { s: this.nextS, n: this.nextN, announced: false };
      this.live.push(m);
      out.push(m);
      this.nextN = (this.nextN % 10) + 1;
      this.nextS += MILESTONE_SPACING;
    }
    return out;
  }
}
