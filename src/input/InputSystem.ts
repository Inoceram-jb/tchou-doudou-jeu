import { claimsPlayer2, P2_NUMPAD, P2_PAD } from '../copilot/CopilotActions';
import type { GameBus } from '../core/events';
import type { ControlsSetting, CopilotDevice } from '../save/schema';
import type { DeviceId } from './actions';
import { KEYBOARD_DEFAULTS, mergeBindings, PAD_DEFAULTS } from './bindingConfig';
import {
  claimsPlayer1,
  gameCodes,
  P1_KEYBOARD,
  P1_PAD,
  P1_TOUCH,
  splitNumpad,
  type BindingSet,
} from './bindings';
import { DEFAULT_BINDINGS, padSettings, type BindingsSettings } from './bindingSettings';
import { GamepadSource } from './GamepadSource';
import { InputMapper, type DeviceFrame } from './InputMapper';
import { InputMode, type ControlMode } from './InputMode';
import { TouchSource } from './TouchSource';
import { KeyboardSource } from './KeyboardSource';
import type { PadFamily } from './padProfiles';
import { PlayerSlots } from './PlayerSlots';
import { PressCapture } from './PressCapture';

const PAD_IDS: readonly DeviceId[] = ['pad0', 'pad1', 'pad2', 'pad3'];
const NOTHING: ReadonlySet<string> = new Set();

/** Le doigt (addendum 0.8) : le monde qu'il touche, le réglage des commandes, l'écran. */
export interface TouchOptions {
  /** Le canvas du jeu ; `null` : le doigt ne touche aucun monde. */
  readonly world: Element | null;
  readonly controls: ControlsSetting;
  /** Écran tactile sans survol (`isTouchScreen`) : tactile au départ. */
  readonly touchScreen: boolean;
}
const NO_TOUCH_SCREEN: TouchOptions = { world: null, controls: 'auto', touchScreen: false };

/**
 * Orchestration des entrées à chaque pas logique : lecture des appareils, attribution
 * des joueurs (J1, et le copilote J2), traduction en actions publiées sur le bus
 * (`action`, `controller`). Les touches de J1 sont celles de `bindings.ts`, avec les choix du
 * parent (`setBindings`, addendum 0.2 §7) ; pendant une capture (`capture`, « Appuie sur… »),
 * les manettes ne font aucune action.
 */
export class InputSystem {
  readonly gamepads = new GamepadSource();
  readonly keyboard = new KeyboardSource();
  readonly slots = new PlayerSlots();
  readonly capture = new PressCapture();
  readonly touch: TouchSource;
  /** Écran tactile sans survol (tablette, téléphone), quel que soit le mode. */
  readonly touchScreen: boolean;
  private readonly mode: InputMode;
  private readonly mapper = new InputMapper();
  private readonly frames: DeviceFrame[] = [];
  /** Un clavier, deux joueurs : touches de J1 et touches du pavé (copilote), réutilisées. */
  private readonly mainKeys = new Set<string>();
  private readonly numpadKeys = new Set<string>();
  private settings: BindingsSettings = DEFAULT_BINDINGS;
  private keyboardSet: BindingSet = P1_KEYBOARD;
  /** Table fusionnée de chaque manette, par clé (recalculée quand les réglages changent). */
  private readonly padSets = new Map<string, BindingSet>();

  constructor(
    private readonly bus: GameBus,
    settings: BindingsSettings = DEFAULT_BINDINGS,
    touch: TouchOptions = NO_TOUCH_SCREEN,
  ) {
    this.setBindings(settings);
    this.touch = new TouchSource(window, touch.world);
    this.touchScreen = touch.touchScreen;
    this.mode = new InputMode(touch.controls, touch.touchScreen);
  }

  /** Commandes du moment : au doigt ou à la manette et au clavier (addendum 0.8 §1). */
  get controlMode(): ControlMode {
    return this.mode.current;
  }

  /** Réglage « Commandes » du parent. */
  setControls(setting: ControlsSetting): void {
    this.mode.set(setting);
  }

  /** Touches choisies par le parent (sauvegarde) : appliquées dès le pas suivant. */
  setBindings(settings: BindingsSettings): void {
    this.settings = settings;
    this.keyboardSet = mergeBindings(KEYBOARD_DEFAULTS, settings.keyboard);
    this.keyboard.gameCodes = gameCodes(this.keyboardSet);
    this.padSets.clear();
  }

  /** Table de J1 sur la manette `pad` (celle de `bindings.ts` si elle est absente). */
  padBindings(pad: number): BindingSet {
    const key = this.gamepads.key(pad);
    if (key === null) return P1_PAD;
    let set = this.padSets.get(key);
    if (!set) {
      set = mergeBindings(PAD_DEFAULTS, padSettings(this.settings, key).controls);
      this.padSets.set(key, set);
    }
    return set;
  }

  /** Table de J1 en ce moment : celle de sa manette, sinon celle du clavier (HUD). */
  p1Bindings(): BindingSet {
    const pad = this.slots.p1PadIndex;
    return pad === null ? this.keyboardSet : this.padBindings(pad);
  }

  get keyboardBindings(): BindingSet {
    return this.keyboardSet;
  }

  /** La manette que règle le menu parent : celle de J1, sinon la première branchée hors copilote. */
  settingsPad(): number | null {
    const p1 = this.slots.p1PadIndex;
    if (p1 !== null && this.gamepads.connected.has(p1)) return p1;
    for (const pad of this.gamepads.connected) if (this.slots.slotForPad(pad) !== 'P2') return pad;
    return null;
  }

  /** Périphérique du copilote (menu parent) : manette 2, pavé numérique + souris, ou aucun. */
  setCopilot(device: CopilotDevice): void {
    if (device === this.slots.copilot) return;
    const pad = this.slots.p2PadIndex;
    this.slots.setCopilot(device);
    // Le pavé change de joueur et la manette 2 est libérée : on repart d'un état propre.
    this.mapper.forget('keyboard');
    this.mapper.forget('numpad');
    if (pad !== null) this.mapper.forget(PAD_IDS[pad] ?? 'pad0');
  }

  /** Famille de la manette de J1 (symboles du HUD) ; `null` : J1 n'a pas de manette. */
  p1Family(): PadFamily | null {
    const pad = this.slots.p1PadIndex;
    return pad === null ? null : this.family(pad);
  }

  /** Famille de la manette du copilote ; `null` s'il n'en a pas. */
  p2Family(): PadFamily | null {
    const pad = this.slots.p2PadIndex;
    return pad === null ? null : this.family(pad);
  }

  /** Symboles de la manette `pad` : ceux choisis par le parent, sinon ceux de sa famille. */
  family(pad: number): PadFamily | null {
    const key = this.gamepads.key(pad);
    const choice = key === null ? 'auto' : padSettings(this.settings, key).glyphs;
    return choice === 'auto' ? this.gamepads.family(pad) : choice;
  }

  update(nowMs: number): void {
    this.gamepads.poll();
    this.slots.update(
      this.gamepads.connected,
      (pad) => claimsPlayer1(this.gamepads.down(pad), this.padBindings(pad)),
      (change) => {
        if (change.kind === 'lost') this.mapper.forget(PAD_IDS[change.pad] ?? 'pad0');
        this.bus.emit('controller', change);
      },
      (pad) => claimsPlayer2(this.gamepads.down(pad)),
    );
    const capturing = this.capture.active;
    if (capturing) this.capture.observe(this.gamepads.connected, this.capturable);

    this.frames.length = 0;
    const keys = this.keyboard.snapshot();
    const keyboard = this.keyboardSet;
    if (this.slots.slotForNumpad() === 'P2') {
      // Un clavier, deux joueurs : flèches et gauche du clavier à J1, pavé numérique à J2.
      splitNumpad(keys, this.mainKeys, this.numpadKeys);
      this.frames.push({ device: 'keyboard', slot: 'P1', bindings: keyboard, down: this.mainKeys });
      this.frames.push({
        device: 'numpad',
        slot: 'P2',
        bindings: P2_NUMPAD,
        down: this.numpadKeys,
      });
    } else {
      this.frames.push({ device: 'keyboard', slot: 'P1', bindings: keyboard, down: keys });
    }
    if (this.touch.takeActivity()) this.mode.note('touch');
    this.frames.push({
      device: 'touch',
      slot: 'P1',
      bindings: P1_TOUCH,
      down: this.touch.snapshot(),
    });
    for (const pad of this.gamepads.connected) {
      const slot = this.slots.slotForPad(pad);
      this.frames.push({
        device: PAD_IDS[pad] ?? 'pad0',
        // Capture : l'appui pris ne doit rien faire (son état est oublié jusqu'au relâchement).
        slot: capturing ? null : slot,
        bindings: slot === 'P2' ? P2_PAD : this.padBindings(pad),
        down: this.gamepads.down(pad),
      });
    }
    this.mapper.update(nowMs, this.frames, (event) => {
      if (event.slot === 'P1' && event.device !== 'touch') this.mode.note('classic');
      if (event.device === 'keyboard' && event.slot === 'P1') {
        this.slots.keyboardActivity((change) => this.bus.emit('controller', change));
      }
      this.bus.emit('action', event);
    });
  }

  dispose(): void {
    this.keyboard.dispose();
    this.touch.dispose();
  }

  /** La capture n'écoute pas la manette du copilote (ses touches ne se règlent pas). */
  private readonly capturable = (pad: number): ReadonlySet<string> =>
    this.slots.slotForPad(pad) === 'P2' ? NOTHING : this.gamepads.down(pad);
}
