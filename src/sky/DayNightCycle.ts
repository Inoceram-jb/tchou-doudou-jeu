import { Color } from 'three';

/**
 * Cycle jour/nuit (GDD §6.4) : 10 minutes, jour 6 min, crépuscule 1,5, nuit 2, aube 0,5.
 * La nuit n'est jamais sombre : bleu nuit lumineux, lune, étoiles, fenêtres allumées.
 * Logique pure : le temps avance par `update(dt)` ; les couleurs sont lues avec `sky()`.
 */
export const PHASE_SECONDS = { day: 360, dusk: 90, night: 120, dawn: 30 } as const;
export type Phase = keyof typeof PHASE_SECONDS;
export const CYCLE_SECONDS = 600;
const DUSK_START = PHASE_SECONDS.day;
const NIGHT_START = DUSK_START + PHASE_SECONDS.dusk;
const DAWN_START = NIGHT_START + PHASE_SECONDS.night;
/** Horloge des phases (`?hour=`, captures) : début (heure) et durée (heures) de chacune. */
const CLOCK: readonly { phase: Phase; start: number; from: number; hours: number }[] = [
  { phase: 'day', start: 0, from: 6, hours: 12 },
  { phase: 'dusk', start: DUSK_START, from: 18, hours: 3 },
  { phase: 'night', start: NIGHT_START, from: 21, hours: 8 },
  { phase: 'dawn', start: DAWN_START, from: 5, hours: 1 },
];

/**
 * Heure d'horloge (0 à 24) → temps du cycle : le jour va de 6 h à 18 h (midi = `NOON`), le
 * crépuscule jusqu'à 21 h, la nuit jusqu'à 5 h, l'aube jusqu'à 6 h.
 */
export function cycleTimeAtHour(hour: number): number {
  for (const c of CLOCK) {
    const into = (((hour - c.from) % 24) + 24) % 24;
    if (into < c.hours) return c.start + (into * PHASE_SECONDS[c.phase]) / c.hours;
  }
  return 0;
}
/** La partie commence le matin, un peu après l'aube. */
const MORNING = 20;
/** « Toujours jour » : plein jour. */
const NOON = 180;
/** Fin de session : crépuscule doré, avant les premières étoiles. */
const SETTLED_DUSK = DUSK_START + 40;
/** « Avancer l'heure » : on arrive à la phase suivante en 10 s (GDD §11, copilote Y). */
export const FAST_FORWARD_SECONDS = 10;
/** Plein jour et pleine nuit : le ciel ne change pas entre ces heures. */
const FULL_DAY: readonly [number, number] = [60, 320];
const FULL_NIGHT: readonly [number, number] = [NIGHT_START, DAWN_START - 30];
/**
 * Le Soleil cède la place à la Lune en un fondu court (s) : ils restaient ensemble tout le
 * crépuscule (0.8.1). Milieux des deux échanges : le ciel rose du crépuscule, et l'aube.
 */
const SUN_MOON_SWAP_SECONDS = 20;
const MOONRISE = DUSK_START + 45;
const MOONSET = DAWN_START + 10;
/**
 * Ce que « avancer l'heure » saute d'un coup (sans saut visible, le ciel y est le même) : sinon,
 * au milieu de la journée, rien ne bougerait à l'écran pendant 5 à 7 s (retour de recette).
 */
const SAME_SKY: readonly (readonly [number, number])[] = [
  FULL_DAY,
  FULL_NIGHT,
  [FULL_DAY[0] + CYCLE_SECONDS, FULL_DAY[1] + CYCLE_SECONDS],
  [FULL_NIGHT[0] + CYCLE_SECONDS, FULL_NIGHT[1] + CYCLE_SECONDS],
];

/** Secondes de `from` à `to` où le ciel change vraiment. */
function changingSeconds(from: number, to: number): number {
  let t = from;
  let total = 0;
  for (const [a, b] of SAME_SKY) {
    if (b <= t) continue;
    if (a >= to) break;
    total += Math.max(0, a - t);
    t = Math.max(t, b);
  }
  return total + Math.max(0, to - t);
}

/** Heure atteinte après `seconds` de ciel qui change, depuis `from`, sans dépasser `to`. */
function afterChanging(from: number, seconds: number, to: number): number {
  let t = from;
  let left = seconds;
  for (const [a, b] of SAME_SKY) {
    if (b <= t) continue;
    const run = Math.max(0, a - t);
    if (left < run) return Math.min(to, t + left);
    left -= run;
    t = b;
  }
  return Math.min(to, t + left);
}

export type TimeMode = 'cycle' | 'day' | 'night';

/** « Toujours jour » et « toujours nuit » : l'heure figée (plein jour, milieu de la pleine nuit). */
const FIXED_TIME: Readonly<Record<TimeMode, number | null>> = {
  cycle: null,
  day: NOON,
  night: (FULL_NIGHT[0] + FULL_NIGHT[1]) / 2,
};

/** Ce que le ciel et l'éclairage doivent montrer à un instant donné. */
export interface SkyState {
  /** Couleur du ciel (le ciel du biome teinté selon l'heure). */
  readonly sky: Color;
  /** Teinte de l'heure et sa force (à appliquer aussi au brouillard, aux collines). */
  readonly tint: Color;
  tintAmount: number;
  readonly sunColor: Color;
  sunIntensity: number;
  readonly hemiSky: Color;
  readonly hemiGround: Color;
  hemiIntensity: number;
  /** Opacités 0..1 : étoiles, lune, fenêtres et lampadaires allumés. */
  stars: number;
  moon: number;
  windows: number;
}

interface Key {
  readonly t: number;
  readonly tint: string;
  readonly amount: number;
  readonly sun: string;
  readonly sunI: number;
  readonly hemiSky: string;
  readonly hemiGround: string;
  readonly hemiI: number;
  readonly stars: number;
  readonly windows: number;
  readonly night: number;
}

const MORNING_KEY = {
  tint: '#FFD2A6',
  amount: 0.18,
  sun: '#FFE2B8',
  sunI: 1.9,
  hemiSky: '#E8EEFF',
  hemiGround: '#B4CC92',
  hemiI: 1.35,
  stars: 0,
  windows: 0,
  night: 0,
};
const DAY_KEY = {
  tint: '#FFFFFF',
  amount: 0,
  sun: '#FFF0D6',
  sunI: 2.3,
  hemiSky: '#D9F1FF',
  hemiGround: '#A9D48A',
  hemiI: 1.5,
  stars: 0,
  windows: 0,
  night: 0,
};
const NIGHT_KEY = {
  tint: '#2F4390',
  amount: 0.8,
  sun: '#B9C8FF',
  sunI: 0.8,
  hemiSky: '#8EA4FF',
  hemiGround: '#3E4F7A',
  hemiI: 1.5,
  stars: 1,
  windows: 1,
  night: 1,
};

/** Images clés le long du cycle (secondes), interpolées en douceur. */
const KEYS: readonly Key[] = [
  { t: 0, ...MORNING_KEY },
  { t: FULL_DAY[0], ...DAY_KEY },
  { t: FULL_DAY[1], ...DAY_KEY },
  {
    t: DUSK_START,
    tint: '#FFB070',
    amount: 0.35,
    sun: '#FFC98F',
    sunI: 2.0,
    hemiSky: '#FFE0C4',
    hemiGround: '#B9B08A',
    hemiI: 1.4,
    stars: 0,
    windows: 0.1,
    night: 0.1,
  },
  {
    t: DUSK_START + 45,
    tint: '#F07A9A',
    amount: 0.55,
    sun: '#FF9C8A',
    sunI: 1.3,
    hemiSky: '#E7C3E6',
    hemiGround: '#8F8FA8',
    hemiI: 1.4,
    stars: 0.4,
    windows: 0.7,
    night: 0.55,
  },
  { t: FULL_NIGHT[0], ...NIGHT_KEY },
  // Le ciel commence à pâlir 30 s avant l'aube (bleu nuit → lilas en 45 s) : sinon le
  // passage, en 30 s d'aube seulement, serait brusque. La phase « nuit » reste de 2 min.
  { t: FULL_NIGHT[1], ...NIGHT_KEY },
  {
    t: DAWN_START + 15,
    tint: '#C59BD8',
    amount: 0.5,
    sun: '#FFC2C8',
    sunI: 1.3,
    hemiSky: '#E9D3F2',
    hemiGround: '#9C9CB0',
    hemiI: 1.4,
    stars: 0.3,
    windows: 0.5,
    night: 0.5,
  },
  { t: CYCLE_SECONDS, ...MORNING_KEY },
];

/** Couleurs des images clés, converties une fois (Three travaille en linéaire). */
const KEY_COLORS = KEYS.map((k) => ({
  tint: new Color(k.tint),
  sun: new Color(k.sun),
  hemiSky: new Color(k.hemiSky),
  hemiGround: new Color(k.hemiGround),
}));

const smooth = (t: number): number => t * t * (3 - 2 * t);
const wrapTime = (t: number): number => ((t % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;

/** Opacité de la Lune (le Soleil a le reste) au temps `t` du cycle. */
function moonAt(t: number): number {
  const swap = (middle: number): number =>
    smooth(Math.min(1, Math.max(0, (t - middle) / SUN_MOON_SWAP_SECONDS + 0.5)));
  return swap(MOONRISE) - swap(MOONSET);
}

export class DayNightCycle {
  /** Appelé quand une nuit entière vient d'être vécue (l'aube arrive). */
  onNightComplete: (() => void) | null = null;
  private t = MORNING;
  private modeValue: TimeMode = 'cycle';
  private ff: { from: number; to: number; span: number; elapsed: number } | null = null;
  /** La nuit en cours a commencé naturellement et n'a pas été sautée. */
  private nightLived = false;
  /** Fin de session : passage au crépuscule en cours, puis heure figée. */
  private settling: { from: number; to: number; elapsed: number; duration: number } | null = null;
  private frozen = false;
  private readonly state: SkyState = {
    sky: new Color(),
    tint: new Color(),
    tintAmount: 0,
    sunColor: new Color(),
    sunIntensity: 0,
    hemiSky: new Color(),
    hemiGround: new Color(),
    hemiIntensity: 0,
    stars: 0,
    moon: 0,
    windows: 0,
  };

  /** Secondes écoulées depuis le début du cycle (le cycle commence au matin). */
  get time(): number {
    return this.t;
  }

  get mode(): TimeMode {
    return this.modeValue;
  }

  set mode(mode: TimeMode) {
    this.modeValue = mode;
    const fixed = FIXED_TIME[mode];
    if (fixed !== null) {
      this.t = fixed;
      this.ff = null;
      this.nightLived = false;
    }
  }

  /** L'heure ne change pas (« toujours jour », « toujours nuit »). */
  private get fixedTime(): number | null {
    return FIXED_TIME[this.modeValue];
  }

  get phase(): Phase {
    const t = this.t;
    if (t < DUSK_START) return 'day';
    if (t < NIGHT_START) return 'dusk';
    if (t < DAWN_START) return 'night';
    return 'dawn';
  }

  /** 0 en plein jour, 1 en pleine nuit, glissant au crépuscule et à l'aube. */
  get nightness(): number {
    return this.sample((k) => k.night);
  }

  /** Lampadaires, fenêtres et phares automatiques allumés. */
  get lightsOn(): boolean {
    return this.nightness > 0.4;
  }

  /**
   * Secondes de jour avant le crépuscule (météo, addendum 0.3 §4) : 0 au crépuscule, la nuit, à
   * l'aube, quand l'heure avance en accéléré et en fin de session ; infini en « toujours jour ».
   */
  get daylightLeft(): number {
    if (this.frozen || this.ff) return 0;
    if (this.modeValue === 'day') return Infinity;
    return Math.max(0, DUSK_START - this.t);
  }

  /** Debug (`?time=`) : se placer à une heure du cycle. */
  setTime(seconds: number): void {
    this.t = wrapTime(seconds);
    this.ff = null;
    this.nightLived = false;
  }

  /** L'heure avance en accéléré (copilote). */
  get fastForwarding(): boolean {
    return this.ff !== null;
  }

  /**
   * Ce que ferait « avancer l'heure » maintenant : aller vers la nuit, vers le matin, ou rien
   * (déjà en cours, mode « toujours jour », fin de session).
   */
  get advanceTarget(): 'night' | 'morning' | null {
    if (this.fixedTime !== null || this.ff || this.frozen) return null;
    return this.nightness < 0.5 ? 'night' : 'morning';
  }

  /**
   * « Avancer l'heure » : jusqu'à la nuit (de jour) ou jusqu'au matin (de nuit), en 10 s, le ciel
   * changeant dès le début. Faux si c'est impossible (cf. `advanceTarget`).
   */
  fastForward(): boolean {
    const target = this.advanceTarget;
    if (!target) return false;
    let to = target === 'night' ? NIGHT_START + 5 : CYCLE_SECONDS + MORNING;
    while (to <= this.t) to += CYCLE_SECONDS;
    this.ff = { from: this.t, to, span: changingSeconds(this.t, to), elapsed: 0 };
    this.nightLived = false;
    return true;
  }

  /**
   * Fin de session (GDD §10.3) : le ciel passe au crépuscule en `seconds` (même en « toujours
   * jour »), puis l'heure reste figée. La nuit ou à l'aube, il reste tel quel.
   */
  settle(seconds: number): void {
    this.ff = null;
    this.frozen = true;
    if (this.t >= DUSK_START) return;
    this.settling = { from: this.t, to: SETTLED_DUSK, elapsed: 0, duration: seconds };
  }

  /** Nouvelle session : retour au matin, le cycle repart. */
  wake(): void {
    this.frozen = false;
    this.settling = null;
    const fixed = this.fixedTime;
    if (fixed !== null) this.t = fixed;
    else this.setTime(MORNING);
  }

  update(dt: number): void {
    const s = this.settling;
    if (s) {
      s.elapsed = Math.min(s.duration, s.elapsed + dt);
      this.t = s.from + ((s.to - s.from) * s.elapsed) / s.duration;
      if (s.elapsed >= s.duration) this.settling = null;
      return;
    }
    if (this.frozen || this.fixedTime !== null) return;
    const before = this.t;
    if (this.ff) {
      const ff = this.ff;
      ff.elapsed = Math.min(FAST_FORWARD_SECONDS, ff.elapsed + dt);
      const seconds = (ff.span * ff.elapsed) / FAST_FORWARD_SECONDS;
      this.t = wrapTime(afterChanging(ff.from, seconds, ff.to));
      if (ff.elapsed >= FAST_FORWARD_SECONDS) {
        this.t = wrapTime(ff.to);
        this.ff = null;
      }
      return;
    }
    const next = before + dt;
    this.t = wrapTime(next);
    // Passages de phase, en temps continu (avant le repliement sur le cycle).
    if (before < NIGHT_START && next >= NIGHT_START) this.nightLived = true;
    if (before < DAWN_START && next >= DAWN_START) {
      if (this.nightLived) this.onNightComplete?.();
      this.nightLived = false;
    }
  }

  /** Dernier état calculé par `sky()` (étoiles, lune, fenêtres…). */
  get lastSky(): Readonly<SkyState> {
    return this.state;
  }

  /**
   * Ciel et éclairage de l'instant, pour le ciel `biomeSky` du biome traversé. L'objet
   * renvoyé est réutilisé d'un appel à l'autre (aucune allocation dans la boucle).
   */
  sky(biomeSky: Color): SkyState {
    const s = this.state;
    const { i, f } = this.segment();
    const a = KEYS[i] as Key;
    const b = KEYS[i + 1] as Key;
    const ca = KEY_COLORS[i] as (typeof KEY_COLORS)[number];
    const cb = KEY_COLORS[i + 1] as (typeof KEY_COLORS)[number];
    s.tint.lerpColors(ca.tint, cb.tint, f);
    s.tintAmount = a.amount + (b.amount - a.amount) * f;
    s.sky.copy(biomeSky).lerp(s.tint, s.tintAmount);
    s.sunColor.lerpColors(ca.sun, cb.sun, f);
    s.sunIntensity = a.sunI + (b.sunI - a.sunI) * f;
    s.hemiSky.lerpColors(ca.hemiSky, cb.hemiSky, f);
    s.hemiGround.lerpColors(ca.hemiGround, cb.hemiGround, f);
    s.hemiIntensity = a.hemiI + (b.hemiI - a.hemiI) * f;
    s.stars = a.stars + (b.stars - a.stars) * f;
    s.moon = moonAt(this.t);
    s.windows = a.windows + (b.windows - a.windows) * f;
    return s;
  }

  private sample(get: (k: Key) => number): number {
    const { i, f } = this.segment();
    const a = get(KEYS[i] as Key);
    return a + (get(KEYS[i + 1] as Key) - a) * f;
  }

  /** Image clé courante et avancement (adouci) vers la suivante. */
  private segment(): { i: number; f: number } {
    const t = this.t;
    let i = 0;
    while (i < KEYS.length - 2 && (KEYS[i + 1] as Key).t <= t) i++;
    const a = KEYS[i] as Key;
    const b = KEYS[i + 1] as Key;
    return { i, f: smooth(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)))) };
  }
}
