import type { AudioManager } from '../audio/AudioManager';
import { WhistleVariation } from '../audio/WhistleVariation';
import { COPILOT_ACTIONS, type CopilotAction } from '../copilot/CopilotActions';
import type { CopilotController } from '../copilot/CopilotController';
import type { DebugOverlay } from '../debug/DebugOverlay';
import type { DepotController } from '../depot/DepotController';
import { IdleCinematic } from '../camera/IdleCinematic';
import type { Action, ActionEvent } from '../input/actions';
import type { Click, MouseSource } from '../input/MouseSource';
import { RateLimiter } from '../input/RateLimiter';
import type { TouchGesture } from '../input/TouchSource';
import { PALETTE } from '../models/palette';
import type { CopilotDevice } from '../save/schema';
import type { SessionStateMachine } from '../session/SessionStateMachine';
import type { JunctionNotice } from '../track/JunctionSystem';
import type { CopilotHud } from '../ui/CopilotHud';
import type { Hud } from '../ui/Hud';
import type { ParentGate } from '../ui/ParentGate';
import type { Priority } from '../voice/VoiceService';
import { houseLine, TRACK_LINE, type LineKey } from '../voice/voiceLines';
import { BIOME_DEFS } from '../world/biomes';
import { touchSounds } from '../copilot/touchSounds';
import type { TouchResult } from '../copilot/WorldTouch';
import type { World } from '../world/World';
import { BufferStopPrompt } from './BufferStopPrompt';
import type { GameBus } from './events';

/** Rayon d'écoute du sifflet (GDD §6.2). */
const WHISTLE_RADIUS = 40;
/** Clics du copilote : au plus un toutes les … ms (comme les autres entrées, GDD §2). */
const TOUCH_MS = 400;
const TOUCH_LOG_SIZE = 50;
/** Actions du copilote qui font le petit son magique (les autres ont déjà leur son ou la voix). */
const MAGIC_SOUND: ReadonlySet<CopilotAction> = new Set([
  'COPILOT_BALLOON',
  'COPILOT_HERD',
  'COPILOT_RAINBOW',
  'COPILOT_TIME',
]);
const isCopilotAction = (a: string): a is CopilotAction =>
  (COPILOT_ACTIONS as readonly string[]).includes(a);
/** Les gestes du doigt vont au dépôt quand Avancer y va (ni menu, ni fondu, ni sortie). */
const DEPOT_TOUCH_PROBE = {
  action: 'ACCELERATE',
  phase: 'press',
  slot: 'P1',
  device: 'touch',
} as const satisfies Pick<ActionEvent, 'action' | 'phase' | 'slot' | 'device'>;
/** Cadence des gestes au dépôt : celle de A pour un toucher, de ←/→ pour un glissé. */
const GESTURE_MS = { tap: 250, pick: 250, swipe: 150 } as const;

/** Ce dont l'aiguillage des entrées a besoin dans le jeu. */
export interface InputRoutingHost {
  readonly bus: GameBus;
  readonly session: SessionStateMachine;
  readonly world: World;
  readonly hud: Hud;
  readonly copilotHud: CopilotHud;
  /** Le menu parent, derrière l'addition. */
  readonly parentGate: ParentGate;
  readonly depot: DepotController;
  readonly copilot: CopilotController;
  readonly mouse: MouseSource;
  /** Le doigt de l'enfant sur le monde, et ses gestes au dépôt (addendum 0.8). */
  readonly touch: {
    take(out: Click[]): Click[];
    takeGestures(out: TouchGesture[]): TouchGesture[];
  };
  readonly audio: AudioManager;
  readonly overlay: DebugOverlay;
  simTimeMs(): number;
  copilotDevice(): CopilotDevice;
  say(keys: LineKey | readonly LineKey[], priority?: Priority): boolean;
  openDepot(fade: boolean): void;
  newSession(): void;
  /** Appui sur l'écran verrouillé (« Appelle un adulte ! »). */
  callAdult(timeMs: number): void;
}

/**
 * Les entrées vers le jeu : chaque action va où l'état de la partie l'envoie (menu parent,
 * dépôt, conduite de J1, magie du copilote) ; clics du copilote ; bulle de l'aiguillage.
 */
export class InputRouting {
  /** Dernier appui de J1 : le rappel des boutons ne dépend que de ses appuis. */
  lastActionMs: number | null = null;
  /** Clics du copilote, pour les e2e (`none`, `animal:moo`, `house:red`, `train`…). */
  readonly touchLog: string[] = [];
  private startedValue: boolean;
  private readonly bufferPrompt = new BufferStopPrompt();
  private readonly whistlePitch = new WhistleVariation();
  /** Veille (addendum 0.2 CAM5) : la cinématique quand J1 ne joue plus. */
  private readonly idle = new IdleCinematic();
  private readonly clicks: Click[] = [];
  private readonly gestures: TouchGesture[] = [];
  private readonly gestureLimiter = new RateLimiter<TouchGesture['kind']>(GESTURE_MS);
  private readonly hudPresses: CopilotAction[] = [];
  private lastTouchMs = Number.NEGATIVE_INFINITY;
  /** Bulle d'aiguillage affichée, et choix verrouillé (le copilote ne peut plus aider). */
  private junctionBubble = false;
  private junctionLocked = false;

  constructor(
    private readonly host: InputRoutingHost,
    autodrive: boolean,
  ) {
    this.startedValue = autodrive;
  }

  /** Le train a démarré depuis la sortie du dépôt (le gros A ne pulse plus). */
  get started(): boolean {
    return this.startedValue;
  }

  /** Après le butoir, « Avance » clignote jusqu'au prochain appui sur A. */
  get bufferHint(): boolean {
    return this.bufferPrompt.hint;
  }

  /** Sortie du dépôt : le gros A pulse de nouveau jusqu'au départ. */
  resetStarted(): void {
    this.startedValue = false;
  }

  /** Le train a touché le butoir : « Avance » clignote, la voix suivra le boing. */
  bufferStop(): void {
    this.bufferPrompt.hit();
  }

  /** Pas fixe du monde : « On repart en avant ? » un peu après le boing (addendum 0.8.1 A2). */
  step(dt: number): void {
    if (this.bufferPrompt.update(dt)) this.host.say('backForward');
  }

  onAction(e: ActionEvent): void {
    const host = this.host;
    if (e.slot === 'P1') this.lastActionMs = e.timeMs;
    host.overlay.pushAction(e);
    host.audio.unlock();
    if (e.slot === 'P1' && this.wakeCamera(e.action)) return;
    // Menu parent (View + Menu 3 s, Ctrl+P) : ouvre et ferme ; ouvert, le jeu ne répond plus.
    switch (host.session.route(e)) {
      case 'menuToggle':
        host.parentGate.toggle(e.device.startsWith('pad'), e.device === 'touch');
        return;
      case 'menuNavigate':
        host.parentGate.navigate(e.action);
        return;
      case 'ignore':
        return;
      case 'callAdult':
        host.callAdult(e.timeMs);
        return;
      case 'restart':
        host.newSession();
        this.begin(e);
        return;
      case 'copilot':
        this.onCopilotAction(e);
        return;
      case 'depot':
        this.begin(e);
        host.depot.handle(e.action, e.phase);
        return;
      case 'drive':
        this.begin(e);
        this.drive(e);
        return;
    }
  }

  /** Veille, à chaque image : 60 s sans appui de J1 (là où elle est permise), la cinématique. */
  updateIdle(allowed: boolean): void {
    const camera = this.host.world.cameraView;
    const view = this.idle.update(this.host.simTimeMs(), this.lastActionMs, allowed, camera.mode);
    if (view) this.host.hud.showCamera(camera.select(view));
  }

  /** Veille : le premier appui de J1 rend la vue d'avant ; vrai s'il s'arrête là (Y). */
  private wakeCamera(action: Action): boolean {
    const wake = this.idle.wake(action);
    if (!wake) return false;
    this.host.hud.showCamera(this.host.world.cameraView.select(wake.view));
    return wake.consumed;
  }

  /** La session commence au premier appui de l'enfant sur Avancer (addendum 0.1.1 §P2). */
  private begin(e: ActionEvent): void {
    if (e.action === 'ACCELERATE' && e.phase === 'press') this.host.session.clock.begin();
  }

  /** J1 sur la voie : crans, sifflet, caméra, dépôt, phares, aiguillage. */
  private drive(e: ActionEvent): void {
    const { world, bus } = this.host;
    const speed = world.train.speedController;
    switch (e.action) {
      case 'ACCELERATE':
      case 'BRAKE':
        this.startedValue = true;
        if (e.action === 'ACCELERATE') this.bufferPrompt.accelerate();
        if (speed.handle(e.action, e.phase, e.timeMs)) bus.emit('notch', { notch: speed.notch });
        break;
      case 'WHISTLE': {
        const { x, z } = world.locoPose;
        bus.emit('whistle', {
          x,
          z,
          radius: WHISTLE_RADIUS,
          pitch: this.whistlePitch.next(e.timeMs),
        });
        break;
      }
      case 'CAMERA':
        this.host.hud.showCamera(world.cameraView.cycle());
        break;
      case 'DEPOT':
        if (e.phase === 'press') this.host.openDepot(true);
        break;
      case 'LIGHTS_ON':
      case 'LIGHTS_OFF':
      case 'LIGHTS_TOGGLE':
        if (e.phase === 'press' && world.headlights.press(e.action)) this.host.audio.playClick();
        break;
      case 'JUNCTION_LEFT':
        world.selectJunction('left');
        break;
      case 'JUNCTION_RIGHT':
        world.selectJunction('right');
        break;
      default:
        // Dépôt, phares, menu parent : plus loin dans M3 et jalons suivants.
        break;
    }
  }

  /**
   * Copilote (GDD §11) : le magicien du monde, sur la voie seulement (le dépôt est à l'enfant).
   * Aiguillage : il choisit à la place de J1, une petite main d'aide le montre.
   */
  private onCopilotAction(e: ActionEvent): void {
    const host = this.host;
    if (e.action === 'JUNCTION_LEFT' || e.action === 'JUNCTION_RIGHT') {
      if (!this.junctionBubble || this.junctionLocked) return;
      const side = e.action === 'JUNCTION_LEFT' ? 'left' : 'right';
      host.world.selectJunction(side);
      host.hud.helpJunction(side);
      return;
    }
    if (!isCopilotAction(e.action)) return;
    const accepted = host.copilot.handle(e.action, host.simTimeMs() / 1000);
    host.copilotHud.flash(e.action, accepted);
    if (accepted && MAGIC_SOUND.has(e.action)) host.audio.playEdu('magic');
  }

  /**
   * Le doigt de l'enfant touche le monde (addendum 0.8 §1), sur la voie ; puis la souris du
   * copilote (pavé numérique + souris) : une pastille du HUD cliquée lance son action, comme sa
   * touche ; un clic sur le monde le touche (GDD §11).
   */
  processClicks(): void {
    const host = this.host;
    host.touch.take(this.clicks);
    if (host.session.interactive) for (const c of this.clicks) this.fingerTouch(c);
    this.depotGestures();
    for (const action of host.copilotHud.take(this.hudPresses)) {
      if (host.copilotDevice() !== 'keyboard') break;
      host.bus.emit('action', {
        action,
        phase: 'press',
        slot: 'P2',
        device: 'mouse',
        timeMs: host.simTimeMs(),
      });
    }
    host.mouse.take(this.clicks);
    if (this.clicks.length === 0) return;
    if (host.copilotDevice() !== 'keyboard' || !host.session.interactive) return;
    for (const c of this.clicks) this.touchWorld(c);
  }

  /**
   * Au dépôt, les gestes du doigt (addendum 0.8 C) : chacun est un appui de J1 ; choisir la loco
   * ou accrocher un wagon vaut Avancer (la session commence).
   */
  private depotGestures(): void {
    const host = this.host;
    host.touch.takeGestures(this.gestures);
    if (this.gestures.length === 0 || host.session.route(DEPOT_TOUCH_PROBE) !== 'depot') return;
    const now = host.simTimeMs();
    for (const g of this.gestures) {
      if (!this.gestureLimiter.tryConsume(g.kind, now)) continue;
      this.lastActionMs = now;
      host.audio.unlock();
      if (host.depot.touch(g)) host.session.clock.begin();
    }
  }

  /** Un toucher de J1 est un appui : pas de veille ; en veille, il rend la vue (comme Y). */
  private fingerTouch(c: Click): void {
    this.lastActionMs = this.host.simTimeMs();
    if (this.wakeCamera('CAMERA')) return;
    this.touchWorld(c);
  }

  /** Les règles du copilote : un toucher toutes les 400 ms au plus. */
  private touchWorld(c: Click): void {
    const now = performance.now();
    if (now - this.lastTouchMs < TOUCH_MS) return;
    this.lastTouchMs = now;
    this.onTouch(this.host.world.worldTouch.touch(c));
  }

  /**
   * Ce qu'a touché le copilote sous le curseur : cris, couleur d'une maison (voix), boing et
   * « ding » (`touchSounds`).
   */
  private onTouch(results: readonly TouchResult[]): void {
    if (results.length === 0) this.logTouch('none');
    let spoken = false;
    for (const r of results) {
      switch (r.kind) {
        case 'animal':
          this.logTouch(`animal:${r.sound ?? ''}`);
          if (r.sound) this.host.bus.emit('animalSound', { sound: r.sound });
          break;
        case 'house':
          this.logTouch(`house:${r.color ?? ''}:${r.name}`);
          if (r.color && !spoken) {
            spoken = true;
            this.host.say(houseLine(r.name, r.color), 'direct');
          }
          break;
        case 'object':
        case 'train':
          this.logTouch(r.kind);
          break;
        case 'line':
          this.logTouch(`line:${r.line}`);
          if (!spoken) {
            spoken = true;
            this.host.say(r.line, 'direct');
          }
          break;
        case 'sky':
          // Moins de 10 s après sa dernière réaction, l'astre ne dit rien.
          this.logTouch(r.reacted ? r.body : `${r.body}:wait`);
          if (r.reacted && !spoken) {
            spoken = true;
            this.host.say(r.body === 'moon' ? 'moonGoodnight' : 'sunLaugh', 'direct');
          }
          break;
      }
    }
    const { boing, ding } = touchSounds(results);
    if (boing) this.host.audio.playBoing();
    if (ding) this.host.audio.playEdu('ding');
  }

  private logTouch(label: string): void {
    this.touchLog.push(label);
    if (this.touchLog.length > TOUCH_LOG_SIZE) this.touchLog.shift();
  }

  /** Aiguillage : bulle du HUD et voix des couleurs (« La voie bleue ! »). */
  onJunction(n: JunctionNotice): void {
    const { hud } = this.host;
    switch (n.type) {
      case 'approach': {
        const j = this.host.world.pendingJunction();
        if (!j) break;
        this.junctionBubble = true;
        this.junctionLocked = false;
        const arrow = (side: 'left' | 'right') => ({
          color: PALETTE[j.branches[side].color],
          icon: BIOME_DEFS[j.branches[side].biome].icon,
        });
        hud.showJunction({ left: arrow('left'), right: arrow('right') }, n.side);
        break;
      }
      case 'select':
        hud.selectJunction(n.side);
        this.host.say(TRACK_LINE[n.color], 'direct');
        break;
      case 'lock':
        this.junctionLocked = true;
        hud.lockJunction(n.side);
        if (n.announce) this.host.say(TRACK_LINE[n.color], 'direct');
        break;
      case 'leave':
      case 'pass':
        this.junctionBubble = false;
        this.junctionLocked = false;
        hud.hideJunction();
        break;
    }
  }
}
