import type { Action } from '../input/actions';
import type { CameraMode } from './CameraRig';

/** Veille : délai sans appui de J1 avant la cinématique (constante à régler à la recette). */
export const IDLE_CINEMATIC_MS = 60_000;

/** Réveil : la vue à rendre, et si l'appui s'arrête là (Y ne passe pas à la vue suivante). */
export interface Wake {
  readonly view: CameraMode;
  readonly consumed: boolean;
}

/**
 * Veille (addendum 0.2 CAM5), logique pure : après 60 s sans appui de J1, la vue passe en
 * cinématique ; le premier appui rend la vue d'avant (et agit normalement, sauf Y qui ne fait
 * que la rendre). Seulement quand elle est permise (sur la voie, en jeu, sans menu ni fondu) ;
 * interdite pendant qu'elle dure, elle rend la vue d'avant. Rien avant le premier appui de J1
 * (conduite automatique). Temps en ms simulées.
 */
export class IdleCinematic {
  /** Vue d'avant la veille ; `null` hors veille. */
  private previous: CameraMode | null = null;
  /** Début de la période où la veille est permise ; `null` si elle ne l'est pas. */
  private allowedSince: number | null = null;

  get active(): boolean {
    return this.previous !== null;
  }

  /** À chaque image : la vue à prendre (entrée en veille, ou sortie forcée), sinon `null`. */
  update(
    nowMs: number,
    lastActionMs: number | null,
    allowed: boolean,
    current: CameraMode,
  ): CameraMode | null {
    if (!allowed) {
      this.allowedSince = null;
      return this.end();
    }
    this.allowedSince ??= nowMs;
    if (this.active || lastActionMs === null || current === 'cinematic') return null;
    if (nowMs - Math.max(this.allowedSince, lastActionMs) < IDLE_CINEMATIC_MS) return null;
    this.previous = current;
    return 'cinematic';
  }

  /** Appui de J1 : en veille, la vue d'avant (et si l'appui s'arrête là) ; sinon `null`. */
  wake(action: Action): Wake | null {
    const view = this.end();
    return view === null ? null : { view, consumed: action === 'CAMERA' };
  }

  private end(): CameraMode | null {
    const view = this.previous;
    this.previous = null;
    return view;
  }
}
