import type { Pose2, Segment } from './segments';

/**
 * Chemin réellement suivi par le train : une suite de segments raccordés, paramétrée par
 * une abscisse curviligne `s` globale (en mètres depuis le début de la session).
 * On l'étend devant (génération) et on l'élague derrière (historique de 300 m, GDD §5.3).
 * Le chemin est toujours linéaire : aux aiguillages, seule la branche choisie y entre.
 */
export class TrackPath {
  private readonly segs: Segment[] = [];
  private readonly starts: number[] = [];
  private emptyS = 0;
  private hint = 0;

  get startS(): number {
    return this.starts[0] ?? this.emptyS;
  }

  get endS(): number {
    const n = this.segs.length;
    return n === 0
      ? this.emptyS
      : (this.starts[n - 1] as number) + (this.segs[n - 1] as Segment).length;
  }

  get segmentCount(): number {
    return this.segs.length;
  }

  /** Segments conservés, du plus ancien au plus récent. */
  get segments(): readonly Segment[] {
    return this.segs;
  }

  /** Abscisse globale du début du i-ème segment conservé. */
  startOf(i: number): number {
    return this.starts[i] ?? this.emptyS;
  }

  append(segment: Segment): void {
    const s = this.endS;
    this.segs.push(segment);
    this.starts.push(s);
  }

  /** Retire les segments entièrement derrière `s` (en gardant toujours le dernier). */
  trimBefore(s: number, onRemove?: (segment: Segment) => void): void {
    let removed = 0;
    while (this.segs.length > 1) {
      const first = this.segs[0] as Segment;
      if ((this.starts[0] as number) + first.length > s) break;
      this.segs.shift();
      this.starts.shift();
      removed++;
      onRemove?.(first);
    }
    this.hint = Math.max(0, this.hint - removed);
    if (this.segs.length === 0) this.emptyS = s;
  }

  /** Ne garde que les `count` premiers segments (fin de session : la voie est coupée devant). */
  truncate(count: number): void {
    if (count < 1 || count >= this.segs.length) return;
    this.segs.length = count;
    this.starts.length = count;
    this.hint = Math.min(this.hint, count - 1);
  }

  /** Écrit dans `out` la pose à l'abscisse globale `s` (bornée aux extrémités du chemin). */
  sample(s: number, out: Pose2): Pose2 {
    if (this.segs.length === 0) throw new Error('TrackPath.sample : chemin vide');
    const i = this.indexAt(s);
    return (this.segs[i] as Segment).sample(s - (this.starts[i] as number), out);
  }

  /** Hauteur de la voie à l'abscisse globale `s` (bornée aux extrémités du chemin). */
  heightAt(s: number): number {
    if (this.segs.length === 0) return 0;
    const i = this.indexAt(s);
    return (this.segs[i] as Segment).heightAt(s - (this.starts[i] as number));
  }

  /** Index du segment qui contient `s` (bornée). */
  indexAt(s: number): number {
    const n = this.segs.length;
    if (s <= (this.starts[0] as number)) return (this.hint = 0);
    if (s >= this.endS) return (this.hint = n - 1);
    // Le train avance de quelques centimètres par pas : on part de l'index précédent.
    for (let i = Math.max(0, this.hint - 1); i <= Math.min(n - 1, this.hint + 1); i++) {
      if (this.contains(i, s)) return (this.hint = i);
    }
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((this.starts[mid] as number) <= s) lo = mid;
      else hi = mid - 1;
    }
    return (this.hint = lo);
  }

  private contains(i: number, s: number): boolean {
    const start = this.starts[i] as number;
    return s >= start && s < start + (this.segs[i] as Segment).length;
  }
}
