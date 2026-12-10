import type { Copilot } from '../copilot/Copilot';
import type { DepotController } from '../depot/DepotController';
import { ShelfHand } from '../depot/ShelfHand';
import type { ActionEvent } from '../input/actions';
import { P1_PAD } from '../input/bindings';
import { driverAway } from '../input/InputMode';
import type { InputSystem } from '../input/InputSystem';
import { LeverHand, NotchLever } from '../input/NotchLever';
import type { SessionStateMachine } from '../session/SessionStateMachine';
import type { Notch } from '../train/SpeedController';
import { DepotTouchHud } from '../ui/DepotTouchHud';
import type { Hud } from '../ui/Hud';
import { TouchHud } from '../ui/TouchHud';
import type { World } from '../world/World';

type Probe = Pick<ActionEvent, 'action' | 'phase' | 'slot' | 'device'>;
/** Le levier n'appuie que si avancer va à la conduite (ni dépôt, ni menu, ni écran calme). */
const LEVER_PROBE: Probe = { action: 'ACCELERATE', phase: 'press', slot: 'P1', device: 'touch' };
/** Le bouton du dépôt ne se montre que si le dépôt peut s'ouvrir (pas pendant la fin douce). */
const DEPOT_PROBE: Probe = { action: 'DEPOT', phase: 'press', slot: 'P1', device: 'touch' };
/** La main de l'étagère montre la 4e case (au milieu, loin des boutons). */
const HAND_SLOT = 3;

/**
 * Les commandes de l'enfant, à chaque image (addendum 0.8) : au doigt ou à la manette et au
 * clavier. Le HUD suit le mode (commandes touchables, couleurs de la manette sans lettres), le
 * copilote se tait en tactile, et le train ralentit jusqu'à l'arrêt quand personne ne peut
 * conduire : manette de J1 perdue (classique), appareil en portrait (tactile). Au doigt, le levier
 * mène le train au cran touché (`NotchLever`) et le pupitre de la cabine s'efface.
 */
export class PlayerControls {
  private readonly touchHud: TouchHud;
  private readonly depotHud: DepotTouchHud;
  private readonly lever = new NotchLever();
  private readonly hand = new LeverHand();
  private readonly shelfHand = new ShelfHand();
  private away = false;

  constructor(
    uiRoot: HTMLElement,
    private readonly input: InputSystem,
    private readonly hud: Hud,
    private readonly world: World,
    private readonly copilot: Copilot,
  ) {
    const aim = (notch: Notch): void => this.lever.aim(notch);
    this.touchHud = new TouchHud(uiRoot, hud.element, aim, input.touchScreen);
    this.depotHud = new DepotTouchHud(hud.element);
  }

  /** `started` : l'enfant a avancé ou freiné depuis le dépôt (`InputRouting.started`). */
  update(
    nowMs: number,
    session: SessionStateMachine,
    started: boolean,
    depot: DepotController,
  ): void {
    const input = this.input;
    const mode = input.controlMode;
    const touch = mode === 'touch';
    const portrait = window.innerHeight > window.innerWidth;
    const speed = this.world.train.speedController;
    const driving = touch && session.route(LEVER_PROBE) === 'drive';
    if (!driving) this.lever.release();
    const press = this.lever.step(speed.notch, nowMs);
    if (press) input.touch.tap(press);
    this.touchHud.update({
      touch,
      portrait,
      notch: this.lever.shown(speed.notch),
      depot: session.route(DEPOT_PROBE) === 'drive' && speed.notch === 0 && speed.speed === 0,
      lights: this.world.headlights.on,
      hand: this.hand.update(driving, started, this.lever.used, nowMs),
    });
    // Au dépôt, au doigt (addendum 0.8 C) : les pots, la rangée des lettres (0.9 D1), la main 👆.
    const atDepot = touch && session.screen === 'depot';
    const shelf = atDepot && depot.shelfShown;
    if (shelf) {
      const reserve = this.depotHud.shelfReserve();
      if (reserve) depot.setShelfReserve(reserve);
    } else if (!touch) depot.setShelfReserve(null);
    this.depotHud.update({
      paint: atDepot ? depot.paintable : null,
      letters: atDepot ? depot.letterRow : null,
      hand: this.shelfHand.update(shelf, depot.shelfUsed, nowMs) ? depot.shelfHand(HAND_SLOT) : null,
    });
    this.world.cameraView.showDashboard(!touch);
    this.copilot.setTouchMode(touch);
    if (touch) this.hud.setPadFamily('xbox', P1_PAD);
    else this.hud.setPadFamily(input.p1Family() ?? 'keyboard', input.p1Bindings());
    const away = driverAway(mode, { padLost: input.slots.isP1Lost, portrait });
    // Une fois par changement : l'arrêt doux part de la vitesse du moment.
    if (away !== this.away) {
      this.away = away;
      this.world.setControllerLost(away);
    }
    this.hud.setControllerLost(away && !touch);
  }

  dispose(): void {
    this.touchHud.dispose();
    this.depotHud.dispose();
  }
}
