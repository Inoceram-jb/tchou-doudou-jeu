import type { InputSystem } from '../input/InputSystem';
import { MouseSource } from '../input/MouseSource';
import type { CopilotDevice } from '../save/schema';
import type { SaveSync } from '../save/SaveSync';
import { CopilotHud } from '../ui/CopilotHud';
import type { World } from '../world/World';
import { CopilotController } from './CopilotController';

/** L'appareil de la photo-souvenir (`photo/Photos`). */
export interface CopilotCamera {
  /** Vrai si la photo est prise. */
  take(): boolean;
}

/**
 * Le copilote (GDD §11) : recharges de ses actions, son HUD discret, la souris (pavé numérique
 * + souris) et son périphérique, réglé au menu parent. Sa magie va au monde, sa photo à
 * l'appareil (addendum 0.2 §8), toujours prêt.
 */
export class Copilot {
  readonly controller: CopilotController;
  readonly hud: CopilotHud;
  readonly mouse: MouseSource;
  /** Mode tactile : pas de copilote (addendum 0.8 §1) ; le réglage du parent est gardé. */
  private touch = false;
  private applied: CopilotDevice | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
    private readonly world: World,
    private readonly save: SaveSync,
    private readonly input: InputSystem,
    camera: CopilotCamera,
  ) {
    this.controller = new CopilotController({
      run: (a) => (a === 'COPILOT_PHOTO' ? camera.take() : world.magic.run(a)),
      can: (a) => a === 'COPILOT_PHOTO' || world.magic.can(a),
    });
    this.hud = new CopilotHud(uiRoot);
    this.mouse = new MouseSource(canvas);
    this.apply();
  }

  /** Le périphérique du copilote en ce moment : aucun en mode tactile, sinon celui du parent. */
  get device(): CopilotDevice {
    return this.touch ? 'off' : this.save.copilotDevice;
  }

  /** Menu parent : nouveau périphérique du copilote (sauvegardé). */
  setDevice(device: CopilotDevice): void {
    this.save.setCopilot(device);
    this.apply();
  }

  /** Mode d'entrée du moment (à chaque image). */
  setTouchMode(touch: boolean): void {
    this.touch = touch;
    this.apply();
  }

  /** À chaque image : le HUD (masqué au dépôt, le dépôt est à l'enfant). */
  updateHud(inDepot: boolean, nowSeconds: number): void {
    this.hud.update(
      inDepot ? 'off' : this.device,
      this.input.p2Family(),
      this.input.slots.p2Present,
      this.controller.status(nowSeconds),
      this.world.night,
    );
  }

  dispose(): void {
    this.mouse.dispose();
    this.hud.dispose();
  }

  /** Entrées du copilote, et la baguette magique en guise de curseur (pavé numérique + souris). */
  private apply(): void {
    const device = this.device;
    if (device === this.applied) return;
    this.applied = device;
    this.input.setCopilot(device);
    this.canvas.classList.toggle('copilot-pointer', device === 'keyboard');
  }
}
