import { AGENT_INFO, type AgentKind, type AnimalSound } from '../life/agentKinds';
import { WHISTLE_REACH } from '../life/WhistleReactions';

/** Au plus trois cris après un coup de sifflet : un chœur lisible, pas une cacophonie. */
export const MAX_CALLS = 3;
/** Un même cri ne revient pas avant 1,2 s (le sifflet, lui, est limité à 0,8 s). */
export const CALL_COOLDOWN = 1.2;
/** Premier cri juste après l'attaque du sifflet, puis un toutes les 0,25 s. */
const FIRST_DELAY = 0.35;
const STAGGER = 0.25;
/** Volume à la limite de portée du sifflet (40 m), 1 tout près. */
const FAR_GAIN = 0.35;
const MAX_PAN = 0.8;

export interface AnimalCall {
  readonly sound: AnimalSound;
  /** Délai avant le cri (s). */
  readonly delay: number;
  /** Volume relatif (0 à 1). */
  readonly gain: number;
  /** Panoramique : −1 à gauche du train, +1 à droite. */
  readonly pan: number;
}

export interface Listener {
  readonly x: number;
  readonly z: number;
  /** Cap du train (convention de cap du projet : direction (cos θ, −sin θ)). */
  readonly heading: number;
}

interface Candidate {
  sound: AnimalSound;
  d: number;
  dx: number;
  dz: number;
}

/**
 * Choisit les cris à jouer (GDD §6.2, §17.2), logique pure : un cri par espèce (la plus
 * proche), les plus proches d'abord, au plus `MAX_CALLS`, échelonnés, plus forts de près,
 * placés à gauche ou à droite ; chaque cri est limité à un toutes les `CALL_COOLDOWN` s.
 */
export class AnimalChorus {
  private readonly lastAt = new Map<AnimalSound, number>();
  private readonly nearest = new Map<AnimalSound, Candidate>();

  react(
    reactions: readonly { readonly kind: AgentKind; readonly x: number; readonly z: number }[],
    listener: Listener,
    now: number,
  ): AnimalCall[] {
    this.nearest.clear();
    for (const r of reactions) {
      const sound = AGENT_INFO[r.kind].sound;
      if (!sound || !this.ready(sound, now)) continue;
      const dx = r.x - listener.x;
      const dz = r.z - listener.z;
      const d = Math.hypot(dx, dz);
      const best = this.nearest.get(sound);
      if (!best || d < best.d) this.nearest.set(sound, { sound, d, dx, dz });
    }
    const chosen = [...this.nearest.values()].sort((a, b) => a.d - b.d).slice(0, MAX_CALLS);
    // Droite du train : (sin θ, cos θ) dans (x, z).
    const rx = Math.sin(listener.heading);
    const rz = Math.cos(listener.heading);
    return chosen.map((c, i) => {
      this.lastAt.set(c.sound, now);
      const lateral = c.d > 1e-6 ? (c.dx * rx + c.dz * rz) / c.d : 0;
      const k = Math.min(1, c.d / WHISTLE_REACH);
      return {
        sound: c.sound,
        delay: FIRST_DELAY + i * STAGGER,
        gain: 1 - (1 - FAR_GAIN) * k,
        pan: Math.max(-MAX_PAN, Math.min(MAX_PAN, lateral * MAX_PAN)),
      };
    });
  }

  /** Un cri isolé (la vache sur la voie) : `null` s'il vient d'être joué. */
  call(sound: AnimalSound, now: number): AnimalCall | null {
    return this.ready(sound, now) ? this.answer(sound, now) : null;
  }

  /**
   * Un cri du wagon bétail : jamais refusé (sa recharge suffit, et ses wagons répondent à la suite,
   * plus vite que `CALL_COOLDOWN`) ; il compte pour les cris suivants.
   */
  answer(sound: AnimalSound, now: number): AnimalCall {
    this.lastAt.set(sound, now);
    return { sound, delay: 0, gain: 1, pan: 0 };
  }

  private ready(sound: AnimalSound, now: number): boolean {
    const last = this.lastAt.get(sound);
    return last === undefined || now - last >= CALL_COOLDOWN;
  }
}
