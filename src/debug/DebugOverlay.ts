import type { ActionEvent } from '../input/actions';
import type { SlotChange } from '../input/PlayerSlots';

export interface DebugInfo {
  readonly seed: number;
  readonly timeScale: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  readonly pads: string;
  readonly extra?: readonly string[];
}

const LOG_SIZE = 10;
const ERROR_LOG_SIZE = 5;
const REFRESH_SECONDS = 0.25;

/**
 * Overlay de développement (GDD §13 M0) : FPS, statistiques de rendu, seed et journal des
 * actions reçues. Touche ² (Backquote) pour l'afficher ou le masquer. Texte réservé au
 * développeur et au parent : il n'est jamais montré à l'enfant hors debug.
 */
export class DebugOverlay {
  private readonly root: HTMLPreElement;
  private readonly log: string[] = [];
  private fps = 0;
  private refreshIn = 0;

  /** Erreurs de la page, les plus récentes d'abord (iPad, iPhone : pas de console). */
  private readonly errors: string[] = [];

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Backquote' && !e.repeat) this.root.hidden = !this.root.hidden;
  };
  private readonly onError = (e: ErrorEvent): void => this.pushError(e.message);
  private readonly onRejection = (e: Event): void =>
    this.pushError(String((e as PromiseRejectionEvent).reason));

  constructor(
    parent: HTMLElement,
    private readonly info: () => DebugInfo,
    visible: boolean,
  ) {
    this.root = document.createElement('pre');
    this.root.className = 'debug-overlay';
    this.root.dataset.testid = 'debug-overlay';
    this.root.hidden = !visible;
    parent.appendChild(this.root);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('error', this.onError);
    window.addEventListener('unhandledrejection', this.onRejection);
  }

  pushAction(e: ActionEvent): void {
    const t = (e.timeMs / 1000).toFixed(2).padStart(7);
    this.pushLine(`${t}s  ${e.slot} ${e.device.padEnd(8)} ${e.action} (${e.phase})`);
  }

  pushController(c: SlotChange): void {
    const label = { assigned: 'attribuée', lost: 'PERDUE', restored: 'retrouvée' }[c.kind];
    this.pushLine(`manette ${c.pad} ${label} → ${c.slot}`);
  }

  /** À appeler à chaque frame rendue. */
  frame(realDtSeconds: number): void {
    if (realDtSeconds > 0) {
      const instant = 1 / realDtSeconds;
      this.fps = this.fps === 0 ? instant : this.fps * 0.9 + instant * 0.1;
    }
    this.refreshIn -= realDtSeconds;
    if (this.root.hidden || this.refreshIn > 0) return;
    this.refreshIn = REFRESH_SECONDS;
    const i = this.info();
    this.root.textContent = [
      `FPS ${this.fps.toFixed(0)}   ×${i.timeScale}`,
      `draw calls ${i.drawCalls}   triangles ${i.triangles}`,
      `géométries ${i.geometries}   textures ${i.textures}`,
      `seed ${i.seed}`,
      `manettes ${i.pads}`,
      ...(i.extra ?? []),
      ...(this.errors.length > 0 ? ['— erreurs —', ...this.errors] : []),
      '— actions —',
      ...this.log,
    ].join('\n');
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('error', this.onError);
    window.removeEventListener('unhandledrejection', this.onRejection);
    this.root.remove();
  }

  private pushLine(line: string): void {
    this.log.unshift(line);
    if (this.log.length > LOG_SIZE) this.log.length = LOG_SIZE;
    this.refreshIn = 0;
  }

  private pushError(message: string): void {
    this.errors.unshift(`⚠ ${message}`);
    if (this.errors.length > ERROR_LOG_SIZE) this.errors.length = ERROR_LOG_SIZE;
    this.refreshIn = 0;
  }
}
