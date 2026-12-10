import { MAX_PIXEL_RATIO } from '../core/Renderer';
import type { ControlMode } from '../input/InputMode';
import { MIN_DECOR_DENSITY } from '../world/decorThinning';

/** Réglages d'un niveau de qualité. */
export interface QualitySettings {
  /** Part du décor de remplissage gardée (arbres, buissons, fleurs, rochers). */
  readonly decor: number;
  /** Ombre du soleil. */
  readonly shadows: boolean;
  /** Plafond du pixelRatio (le renderer prend min(devicePixelRatio, ce plafond)). */
  readonly pixelRatio: number;
}

/**
 * Du plus beau au plus léger (plan M4.6) : densité du décor, puis ombres, puis pixelRatio.
 * GDD §16 : pixelRatio ≤ `MAX_PIXEL_RATIO` (1,5).
 */
export const QUALITY_LEVELS: readonly QualitySettings[] = [
  { decor: 1, shadows: true, pixelRatio: MAX_PIXEL_RATIO },
  { decor: 0.6, shadows: true, pixelRatio: MAX_PIXEL_RATIO },
  { decor: 0.6, shadows: false, pixelRatio: MAX_PIXEL_RATIO },
  { decor: 0.6, shadows: false, pixelRatio: 1 },
  { decor: MIN_DECOR_DENSITY, shadows: false, pixelRatio: 0.75 },
];

export const TARGET_FPS = 50;
/**
 * Au doigt (addendum 0.8) : 40 i/s. Un écran à 90 Hz ne laisse que 45 i/s (une
 * image sur deux), quel que soit le niveau : viser 50 dépouillait le monde pour rien.
 */
export const TOUCH_TARGET_FPS = 40;

/** La cible du mode de commandes du moment. */
export function targetFps(mode: ControlMode): number {
  return mode === 'touch' ? TOUCH_TARGET_FPS : TARGET_FPS;
}
/** Il faut 5 s d'affilée sous la cible pour descendre d'un cran. */
export const SUSTAIN_SECONDS = 5;
/** Mise en route (chargement, compilation des shaders, retour du dépôt) : pas de mesure. */
export const WARMUP_SECONDS = 3;
/** La moyenne se fait par tranches d'une seconde. */
const BUCKET_SECONDS = 1;
/** Une image plus longue (onglet caché, pause du débogueur) est ignorée. */
const MAX_FRAME_SECONDS = 0.25;

/**
 * Qualité adaptative, logique pure : la moyenne d'images par seconde est faite par tranches
 * d'une seconde ; 5 s d'affilée sous la cible (50 fps, 40 au doigt) font descendre d'un cran, puis la mesure repart
 * après une nouvelle mise en route. On ne remonte pas en cours de session (pas de yo-yo).
 * Un niveau imposé (`?quality=`) fige tout.
 */
export class AdaptiveQuality {
  private levelValue: number;
  private readonly locked: boolean;
  private warmup = WARMUP_SECONDS;
  private bucketTime = 0;
  private bucketFrames = 0;
  private slow = 0;
  private fpsValue = 0;

  /** `target` : la cible du moment, en images/s (elle suit le mode de commandes). */
  constructor(
    fixedLevel: number | null = null,
    private readonly target: () => number = () => TARGET_FPS,
  ) {
    this.locked = fixedLevel !== null;
    this.levelValue = Math.max(0, Math.min(QUALITY_LEVELS.length - 1, fixedLevel ?? 0));
  }

  get level(): number {
    return this.levelValue;
  }

  get settings(): QualitySettings {
    return QUALITY_LEVELS[this.levelValue] as QualitySettings;
  }

  /** Dernière moyenne mesurée (images/s), pour l'overlay. */
  get fps(): number {
    return this.fpsValue;
  }

  /** Une image affichée en `dt` s ; renvoie vrai si le niveau vient de changer. */
  frame(dt: number): boolean {
    if (dt > MAX_FRAME_SECONDS || dt <= 0) {
      this.bucketTime = 0;
      this.bucketFrames = 0;
      return false;
    }
    if (this.warmup > 0) {
      this.warmup -= dt;
      return false;
    }
    this.bucketTime += dt;
    this.bucketFrames++;
    if (this.bucketTime < BUCKET_SECONDS) return false;
    this.fpsValue = this.bucketFrames / this.bucketTime;
    this.slow = this.fpsValue < this.target() ? this.slow + this.bucketTime : 0;
    this.bucketTime = 0;
    this.bucketFrames = 0;
    if (this.locked || this.slow < SUSTAIN_SECONDS) return false;
    if (this.levelValue >= QUALITY_LEVELS.length - 1) return false;
    this.levelValue++;
    this.restart();
    return true;
  }

  /** Nouvelle mise en route : la mesure repart de zéro (changement d'écran, de niveau). */
  restart(): void {
    this.warmup = WARMUP_SECONDS;
    this.bucketTime = 0;
    this.bucketFrames = 0;
    this.slow = 0;
  }
}
