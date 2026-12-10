/**
 * Générateur pseudo-aléatoire seedé (mulberry32), seule source d'aléa du jeu.
 * `Math.random()` est interdit dans `src/` (règle ESLint) : même seed ⇒ même monde.
 *
 * `fork(label)` crée un sous-flux qui ne dépend que de (seed, label) — ni des tirages
 * déjà faits par le parent, ni de l'ordre d'appel. Chaque système, chunk ou branche
 * d'aiguillage tire donc dans son propre flux.
 */
export interface WeightedEntry<T> {
  readonly item: T;
  readonly weight: number;
}

export interface Rng {
  readonly seed: number;
  /** Flottant dans [0, 1). */
  next(): number;
  /** Flottant dans [min, max). */
  range(min: number, max: number): number;
  /** Entier dans [min, max] (bornes incluses). */
  int(min: number, max: number): number;
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
  weighted<T>(entries: readonly WeightedEntry<T>[]): T;
  fork(label: string): Rng;
}

/** Hash cyrb53 réduit à un entier 32 bits non signé. */
export function hashString(text: string, seed: number): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 ^ h2) >>> 0;
}

class Mulberry32 implements Rng {
  private state: number;

  constructor(readonly seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Rng.pick : tableau vide');
    return items[Math.floor(this.next() * items.length)] as T;
  }

  weighted<T>(entries: readonly WeightedEntry<T>[]): T {
    let total = 0;
    for (const e of entries) total += Math.max(0, e.weight);
    if (total <= 0) throw new Error('Rng.weighted : aucun poids positif');
    let r = this.next() * total;
    for (const e of entries) {
      if (e.weight <= 0) continue;
      r -= e.weight;
      if (r < 0) return e.item;
    }
    // Arrondi flottant : on retombe sur le dernier élément de poids positif.
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i] as WeightedEntry<T>;
      if (e.weight > 0) return e.item;
    }
    throw new Error('Rng.weighted : inatteignable');
  }

  fork(label: string): Rng {
    return new Mulberry32(hashString(label, this.seed));
  }
}

export function createRng(seed: number): Rng {
  return new Mulberry32(seed);
}

/** Seed de session (hors génération : vient de l'aléa cryptographique du navigateur). */
export function randomSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] ?? 0;
}
