/**
 * Sonde des manettes (`?scene=padprobe`, dev seulement ; addendum 0.2 §6) : guide l'adulte
 * position par position (« le bouton du bas »…), relève ce qui s'écarte du repos et exporte un
 * JSON. Ces relevés deviennent les fixtures de `tests/unit/input/fixtures/` : la détection des
 * familles et les tables d'indices se testent sur de vraies manettes.
 *
 * Logique pure : la page (`PadProbePage`) lui passe les manettes à chaque image.
 */

/** Ce que la sonde lit d'une manette (sous-ensemble de `Gamepad`). */
export interface ProbePad {
  readonly id: string;
  readonly mapping: string;
  readonly buttons: readonly { readonly pressed: boolean }[];
  readonly axes: readonly number[];
}

/** Instantané brut : indices des boutons enfoncés et valeur de chaque axe. */
export interface PadSnapshot {
  readonly pressed: readonly number[];
  readonly axes: readonly number[];
}

export const PROBE_STEPS = [
  { position: 'bottom', prompt: 'le bouton du bas', hint: 'A Xbox · ✕ PlayStation · B Nintendo' },
  { position: 'right', prompt: 'le bouton de droite', hint: 'B · ○ · A' },
  { position: 'left', prompt: 'le bouton de gauche', hint: 'X · □ · Y' },
  { position: 'top', prompt: 'le bouton du haut', hint: 'Y · △ · X' },
  { position: 'shoulderLeft', prompt: "l'épaule gauche", hint: 'LB · L1 · L' },
  { position: 'shoulderRight', prompt: "l'épaule droite", hint: 'RB · R1 · R' },
  { position: 'triggerLeft', prompt: 'la gâchette gauche', hint: 'LT · L2 · ZL' },
  { position: 'triggerRight', prompt: 'la gâchette droite', hint: 'RT · R2 · ZR' },
  { position: 'view', prompt: 'le petit bouton du milieu, à gauche', hint: 'View · Select · −' },
  { position: 'menu', prompt: 'le petit bouton du milieu, à droite', hint: 'Menu · Start · +' },
  { position: 'dpadUp', prompt: 'la croix vers le haut', hint: '' },
  { position: 'dpadDown', prompt: 'la croix vers le bas', hint: '' },
  { position: 'dpadLeft', prompt: 'la croix vers la gauche', hint: '' },
  { position: 'dpadRight', prompt: 'la croix vers la droite', hint: '' },
  { position: 'stickLeft', prompt: 'le stick gauche poussé à gauche', hint: '' },
  { position: 'stickRight', prompt: 'le stick gauche poussé à droite', hint: '' },
] as const;

export type ProbeStep = (typeof PROBE_STEPS)[number];
export type ProbePosition = ProbeStep['position'];

export type ProbeRecord =
  | {
      readonly position: ProbePosition;
      /** Boutons enfoncés pendant l'appui et pas au repos. */
      readonly buttons: readonly number[];
      /** Axes écartés du repos, avec leur valeur. */
      readonly axes: readonly { readonly index: number; readonly value: number }[];
      readonly snapshot: PadSnapshot;
      readonly skipped?: never;
    }
  | { readonly position: ProbePosition; readonly skipped: true };

export interface PadFixture {
  readonly format: 'tchou-padprobe/1';
  readonly label: string;
  readonly id: string;
  readonly mapping: string;
  readonly buttonCount: number;
  readonly axisCount: number;
  readonly rest: PadSnapshot;
  readonly steps: readonly ProbeRecord[];
  readonly date: string;
  readonly userAgent: string;
}

export type ProbePhase = 'waiting' | 'rest' | 'step' | 'done';

/** Repos : rien d'enfoncé et rien qui bouge pendant ce temps (ms). */
export const REST_MS = 600;
/** Fin d'un appui : retour au repos tenu ce temps (ms), contre les rebonds. */
export const RELEASE_MS = 120;
/** Écart minimal d'un axe : au-dessus du bruit des sticks, sous le pas du « hat » (2/7). */
const AXIS_DEVIATION = 0.25;
/** Stabilité du repos : un axe qui varie de moins que ça ne bouge pas. */
const AXIS_STILL = 0.02;

const round = (v: number): number => Math.round(v * 10_000) / 10_000;

function snapshotOf(pad: ProbePad): PadSnapshot {
  const pressed: number[] = [];
  pad.buttons.forEach((b, i) => {
    if (b.pressed) pressed.push(i);
  });
  return { pressed, axes: pad.axes.map(round) };
}

interface Deviation {
  readonly buttons: readonly number[];
  readonly axes: readonly { readonly index: number; readonly value: number }[];
  /** Pour garder l'instantané le plus net d'un appui : nombre d'écarts, puis leur ampleur. */
  readonly score: number;
}

function deviation(now: PadSnapshot, rest: PadSnapshot): Deviation {
  const buttons = now.pressed.filter((i) => !rest.pressed.includes(i));
  const axes: { index: number; value: number }[] = [];
  let amplitude = 0;
  now.axes.forEach((value, index) => {
    const delta = Math.abs(value - (rest.axes[index] ?? 0));
    if (delta < AXIS_DEVIATION) return;
    axes.push({ index, value });
    amplitude += delta;
  });
  return { buttons, axes, score: (buttons.length + axes.length) * 10 + amplitude };
}

function sameSnapshot(a: PadSnapshot, b: PadSnapshot): boolean {
  if (a.pressed.length !== b.pressed.length || a.axes.length !== b.axes.length) return false;
  if (a.pressed.some((v, i) => v !== b.pressed[i])) return false;
  return a.axes.every((v, i) => Math.abs(v - (b.axes[i] ?? 0)) < AXIS_STILL);
}

export class PadProbe {
  phase: ProbePhase = 'waiting';
  /** Indice (Gamepad API) de la manette sondée ; `null` tant qu'aucune ne s'est réveillée. */
  padIndex: number | null = null;
  private pad: ProbePad | null = null;
  private rest: PadSnapshot | null = null;
  private records: ProbeRecord[] = [];
  /** Repos candidat et depuis quand il tient. */
  private still: { snapshot: PadSnapshot; since: number } | null = null;
  /** Appui en cours : le meilleur instantané, et depuis quand la manette est revenue au repos. */
  private held: { best: Deviation; snapshot: PadSnapshot; releasedAt: number | null } | null = null;

  /** Étape en cours (`null` hors de la phase `step`). */
  get step(): ProbeStep | null {
    return this.phase === 'step' ? (PROBE_STEPS[this.records.length] ?? null) : null;
  }

  /** Dernier état lu de la manette sondée (affichage en direct). */
  get current(): ProbePad | null {
    return this.pad;
  }

  /** Étapes relevées jusqu'ici. */
  get steps(): readonly ProbeRecord[] {
    return this.records;
  }

  feed(pads: readonly (ProbePad | null)[], nowMs: number): void {
    if (this.padIndex === null) this.choose(pads);
    if (this.padIndex === null) return;
    const pad = pads[this.padIndex];
    if (!pad) return;
    this.pad = pad;
    const snapshot = snapshotOf(pad);
    if (this.phase === 'rest') this.watchRest(snapshot, nowMs);
    else if (this.phase === 'step') this.watchStep(snapshot, nowMs);
  }

  /** La position n'existe pas sur cette manette (ou l'adulte ne la trouve pas). */
  skip(): void {
    const step = this.step;
    if (!step) return;
    this.commit({ position: step.position, skipped: true });
  }

  /** Revient à l'étape précédente (appui raté). */
  back(): void {
    if (this.records.length === 0 || (this.phase !== 'step' && this.phase !== 'done')) return;
    this.records.pop();
    this.held = null;
    this.phase = 'step';
  }

  /** Tout reprendre (autre manette, autre mode). */
  restart(): void {
    this.phase = 'waiting';
    this.padIndex = null;
    this.pad = null;
    this.rest = null;
    this.records = [];
    this.still = null;
    this.held = null;
  }

  fixture(label: string, date: string, userAgent: string): PadFixture {
    const pad = this.pad;
    return {
      format: 'tchou-padprobe/1',
      label,
      id: pad?.id ?? '',
      mapping: pad?.mapping ?? '',
      buttonCount: pad?.buttons.length ?? 0,
      axisCount: pad?.axes.length ?? 0,
      rest: this.rest ?? { pressed: [], axes: [] },
      steps: [...this.records],
      date,
      userAgent,
    };
  }

  /** La manette qui a un bouton enfoncé ; à défaut, la seule branchée. */
  private choose(pads: readonly (ProbePad | null)[]): void {
    const present = pads.flatMap((p, i) => (p ? [i] : []));
    const pressing = present.find((i) => pads[i]?.buttons.some((b) => b.pressed));
    const index = pressing ?? (present.length === 1 ? present[0] : undefined);
    if (index === undefined) return;
    this.padIndex = index;
    this.phase = 'rest';
  }

  private watchRest(snapshot: PadSnapshot, nowMs: number): void {
    if (snapshot.pressed.length > 0) {
      this.still = null;
      return;
    }
    if (!this.still || !sameSnapshot(this.still.snapshot, snapshot)) {
      this.still = { snapshot, since: nowMs };
      return;
    }
    if (nowMs - this.still.since < REST_MS) return;
    this.rest = this.still.snapshot;
    this.phase = 'step';
  }

  private watchStep(snapshot: PadSnapshot, nowMs: number): void {
    const step = this.step;
    if (!step || !this.rest) return;
    const dev = deviation(snapshot, this.rest);
    const moved = dev.buttons.length + dev.axes.length > 0;
    if (!this.held) {
      if (moved) this.held = { best: dev, snapshot, releasedAt: null };
      return;
    }
    if (moved) {
      this.held.releasedAt = null;
      if (dev.score > this.held.best.score) {
        this.held.best = dev;
        this.held.snapshot = snapshot;
      }
      return;
    }
    this.held.releasedAt ??= nowMs;
    if (nowMs - this.held.releasedAt < RELEASE_MS) return;
    const { best, snapshot: held } = this.held;
    this.commit({
      position: step.position,
      buttons: best.buttons,
      axes: best.axes,
      snapshot: held,
    });
  }

  private commit(record: ProbeRecord): void {
    this.records.push(record);
    this.held = null;
    if (this.records.length === PROBE_STEPS.length) this.phase = 'done';
  }
}
