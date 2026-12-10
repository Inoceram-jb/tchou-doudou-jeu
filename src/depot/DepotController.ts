import type { Action, ActionPhase } from '../input/actions';
import type { Click } from '../input/MouseSource';
import type { TouchGesture } from '../input/TouchSource';
import type { BaseColor } from '../models/palette';
import { LOCKED_BY, LOCO_IDS, type LocoId, type TrainConfig } from '../train/catalog';
import type { SurpriseId } from '../unlocks/UnlockRules';
import type { DriverLook, HatId, WhistleVariant } from '../save/schema';
import { ALBUM_PAGES, type AlbumPageId } from '../stickers/catalog';
import {
  DepotLogic,
  type DepotEffect,
  type DepotTouch,
  type HatHint,
  type LetterRow,
  type ShelfItem,
} from './DepotLogic';
import type { ShelfReserve } from './depotLayout';
import { depotTouchOf } from './depotTouch';
import { COLOR_LINE, letterLine, wagonCountLine, type LineKey } from '../voice/voiceLines';

/** Un point de l'écran, de −1 à 1 (y vers le haut). */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/** Un toucher qui vaut Avancer : la session commence (addendum 0.1.1 §P2). */
const ADVANCE: ReadonlySet<DepotEffect['type']> = new Set([
  'locoChosen',
  'wagonAttached',
  'trainFull',
]);

/** Ce que le contrôleur demande à la vue 3D du dépôt (`DepotScene`). */
export interface DepotView {
  /** Ce qu'il y a sous le doigt : une loco de la plaque, une case de l'étagère, un véhicule. */
  pick(click: Click): DepotTouch | null;
  /** Centre à l'écran (−1 à 1) d'une loco, d'une case ou d'un véhicule ; `null` : pas visible. */
  pointOf(target: DepotTouch): ScreenPoint | null;
  /** Place de l'étagère (au doigt : à gauche des boutons) ; `null` : celle de la manette. */
  setShelfReserve(reserve: ShelfReserve | null): void;
  /** `hidden` : rangs des locos surprises pas encore débloquées. */
  open(locoIndex: number, hidden: readonly number[]): void;
  showLoco(index: number, onArrive: () => void): void;
  showTrainStep(config: TrainConfig): void;
  showLocoStep(index: number): void;
  updateTrain(config: TrainConfig, onArrive?: () => void): void;
  wiggle(): void;
  setShelf(selected: number, items: readonly ShelfItem[], letter: string | null): void;
  /** Chapeau du conducteur (surprise) sur les locos du dépôt et le train composé. */
  setHat(hat: HatId): void;
  startExit(): void;
  readonly exitDone: boolean;
  update(dt: number): void;
}

/** Sons, voix et HUD du dépôt, et la fin (train composé). */
export interface DepotOutputs {
  /** Réplique en réponse directe à l'enfant. */
  say(key: LineKey): void;
  /** Sifflet de la loco, ou le canard (surprise). */
  whistle(loco: LocoId, variant: WhistleVariant): void;
  /** Sifflet ou chapeau changé : à sauvegarder. */
  look(look: DriverLook): void;
  /** « Clac » d'un wagon qui s'accroche. */
  clack(): void;
  /** Un wagon retiré. */
  pop(): void;
  /** Grand chiffre (comptage des wagons), sur la couleur du wagon attaché. */
  showCount(count: number, color: BaseColor): void;
  /** Album d'autocollants : la page ouverte, ou `null` (refermé). */
  album(page: AlbumPageId | null): void;
  /** Juke-box : la musique désignée sur sa page (`null` : aucune entendue). */
  jukeboxSelect(key: string | null): void;
  /** Juke-box : la musique à jouer au dépôt, ou `null` (celle du dépôt revient). */
  jukeboxPlay(key: string | null): void;
  /** Le train est sorti du hangar : on repart avec lui. */
  done(config: TrainConfig): void;
}

/**
 * Orchestration du dépôt (GDD §8.3) : traduit les effets de `DepotLogic` en images (plaque
 * tournante, étagère, wagon qui glisse, train qui gigote ou qui sort), en sons et en voix.
 */
export class DepotController {
  private logic: DepotLogic | null = null;
  private exitConfig: TrainConfig | null = null;
  private shelfUsedValue = false;

  constructor(
    private readonly view: DepotView,
    private readonly outputs: DepotOutputs,
    private readonly letters: () => readonly string[],
    /** Surprises débloquées (loco Étoile, wagon arc-en-ciel…). */
    private readonly unlocked: (id: SurpriseId) => boolean = () => false,
    /** Sifflet et chapeau sauvegardés. */
    private readonly look: () => DriverLook = () => ({ whistle: 'normal', hat: 'none' }),
    /** Musiques déjà entendues (juke-box). */
    private readonly heardMusic: () => ReadonlySet<string> = () => new Set(),
  ) {}

  get isOpen(): boolean {
    return this.logic !== null;
  }

  /** Étape loco tant que l'enfant n'a pas validé sa loco (le gros A pulse). */
  get choosingLoco(): boolean {
    return this.logic?.step === 'loco' && !this.exitConfig;
  }

  /** Indice des chapeaux pour le HUD (éteint dès que le train s'en va). */
  get hatHint(): HatHint {
    return this.logic && !this.exitConfig ? this.logic.hatHint : 'off';
  }

  /** Ce qu'on entendra en appuyant sur X (icône du HUD). */
  get nextWhistle(): WhistleVariant {
    return this.logic?.nextWhistle ?? 'normal';
  }

  /** Couleur du dernier wagon, que les pots repeignent (`null` : pots cachés). */
  get paintable(): BaseColor | null {
    return this.exitConfig ? null : (this.logic?.paintable ?? null);
  }

  /** Rangée des lettres au doigt, sous les pots (`null` : cachée). */
  get letterRow(): LetterRow | null {
    return this.exitConfig ? null : (this.logic?.letterRow ?? null);
  }

  /** Étape wagons, album fermé, avant la sortie : l'étagère se touche. */
  get shelfShown(): boolean {
    const logic = this.logic;
    return !!logic && !this.exitConfig && logic.step === 'wagons' && logic.albumPage === null;
  }

  /** Un wagon de l'étagère a déjà été accroché au doigt (la main d'aide ne revient plus). */
  get shelfUsed(): boolean {
    return this.shelfUsedValue;
  }

  /** Place de l'étagère : au doigt, à gauche des boutons du coin (addendum 0.8 C). */
  setShelfReserve(reserve: ShelfReserve | null): void {
    this.view.setShelfReserve(reserve);
  }

  /** Main d'aide : sur la case `slot` de l'étagère ; `null` : cachée. */
  shelfHand(slot: number): ScreenPoint | null {
    return this.shelfShown ? this.view.pointOf({ type: 'shelf', slot }) : null;
  }

  /** e2e : centre à l'écran d'une loco, d'une case de l'étagère ou d'un véhicule du train. */
  debugPoint(target: DepotTouch): ScreenPoint | null {
    return this.logic ? this.view.pointOf(target) : null;
  }

  /**
   * Un geste du doigt (addendum 0.8 C) : un toucher du monde (la vue dit ce qu'il y a dessous),
   * d'un élément de l'album ou d'un pot, ou un glissé. Vrai s'il vaut Avancer.
   */
  touch(g: TouchGesture): boolean {
    const logic = this.logic;
    if (!logic || this.exitConfig) return false;
    const t = this.touched(g);
    if (!t) return false;
    const effects = logic.touch(t);
    if (t.type === 'shelf' && effects.length > 0) this.shelfUsedValue = true;
    for (const effect of effects) this.apply(effect, logic);
    return effects.some((e) => ADVANCE.has(e.type));
  }

  private touched(g: TouchGesture): DepotTouch | null {
    switch (g.kind) {
      case 'tap':
        return this.view.pick(g.click);
      case 'pick':
        return depotTouchOf(g.key);
      case 'swipe':
        return { type: 'swipe', dir: g.dir };
    }
  }

  /**
   * Debug et e2e : étape (0 loco, 1 wagons), loco montrée, case de l'étagère, page de l'album
   * ouverte (-1 : fermé), wagons du train composé.
   */
  get debugState(): { step: number; loco: number; shelf: number; album: number; wagons: number } {
    const logic = this.logic;
    if (!logic) return { step: -1, loco: -1, shelf: -1, album: -1, wagons: -1 };
    const page = logic.albumPage;
    return {
      step: logic.step === 'loco' ? 0 : 1,
      loco: LOCO_IDS.indexOf(logic.shownLoco),
      shelf: logic.shelfSlot,
      album: page === null ? -1 : ALBUM_PAGES.indexOf(page),
      wagons: logic.config.wagons.length,
    };
  }

  open(config: TrainConfig): void {
    const look = this.look();
    this.logic = new DepotLogic(config, this.letters, this.unlocked, look, this.heardMusic);
    this.exitConfig = null;
    this.outputs.album(null);
    this.outputs.jukeboxPlay(null);
    const hidden: number[] = [];
    LOCO_IDS.forEach((id, i) => {
      const surprise = LOCKED_BY[id];
      if (surprise && !this.unlocked(surprise) && id !== config.loco) hidden.push(i);
    });
    this.view.open(LOCO_IDS.indexOf(config.loco), hidden);
    this.view.setHat(look.hat);
  }

  /** Renvoie vrai si l'action est consommée par le dépôt (ouvert). */
  handle(action: Action, phase: ActionPhase): boolean {
    const logic = this.logic;
    if (!logic) return false;
    if (this.exitConfig) return true;
    for (const effect of logic.handle(action, phase)) this.apply(effect, logic);
    return true;
  }

  update(dt: number): void {
    if (!this.logic) return;
    this.view.update(dt);
    if (this.exitConfig && this.view.exitDone) {
      const config = this.exitConfig;
      this.logic = null;
      this.exitConfig = null;
      this.outputs.done(config);
    }
  }

  private apply(effect: DepotEffect, logic: DepotLogic): void {
    switch (effect.type) {
      case 'locoShown':
        this.view.showLoco(LOCO_IDS.indexOf(effect.loco), () =>
          this.outputs.whistle(effect.loco, logic.look.whistle),
        );
        break;
      case 'locoChosen':
        this.view.showTrainStep(logic.config);
        this.refreshShelf(logic);
        break;
      case 'backToLoco':
        this.view.showLocoStep(LOCO_IDS.indexOf(effect.loco));
        break;
      case 'shelfMoved':
        this.refreshShelf(logic);
        break;
      case 'colorChanged':
        this.refreshShelf(logic);
        this.outputs.say(COLOR_LINE[effect.color]);
        break;
      case 'letterChanged':
        this.refreshShelf(logic);
        this.sayLetter(effect.letter);
        break;
      case 'wagonLettered':
        this.view.updateTrain(logic.config);
        this.sayLetter(effect.letter);
        break;
      case 'wagonAttached': {
        const { count, wagon } = effect;
        this.view.updateTrain(logic.config, () => {
          this.outputs.clack();
          this.outputs.showCount(count, wagon.color);
          const line = wagonCountLine(count);
          if (line) this.outputs.say(line);
        });
        break;
      }
      case 'wagonRemoved':
        this.view.updateTrain(logic.config);
        this.outputs.pop();
        break;
      case 'trainFull':
        this.view.wiggle();
        this.outputs.say('trainFull');
        break;
      case 'whistle':
        this.outputs.whistle(effect.loco, effect.variant);
        break;
      case 'whistleChanged':
        this.outputs.look(logic.look);
        break;
      case 'hatChanged':
        this.view.setHat(effect.hat);
        this.outputs.pop();
        this.outputs.look(logic.look);
        break;
      case 'albumOpened':
        this.outputs.album(effect.page);
        this.outputs.pop();
        break;
      case 'albumTurned':
        this.outputs.album(effect.page);
        if (effect.page === 'music') this.outputs.jukeboxSelect(logic.jukeboxKey);
        this.outputs.clack();
        break;
      case 'albumClosed':
        this.outputs.album(null);
        this.outputs.jukeboxPlay(null);
        break;
      case 'jukeboxMoved':
        this.outputs.jukeboxSelect(effect.key);
        this.outputs.pop();
        break;
      case 'jukeboxPlay':
        this.outputs.jukeboxPlay(effect.key);
        break;
      case 'wagonPainted':
        this.view.updateTrain(logic.config);
        this.outputs.say(COLOR_LINE[effect.color]);
        break;
      case 'exit':
        this.exitConfig = effect.config;
        if (logic.step === 'loco') this.view.showTrainStep(effect.config);
        this.view.startExit();
        this.outputs.say('letsgo');
        break;
    }
  }

  /** « D ! » */
  private sayLetter(letter: string): void {
    const line = letterLine(letter);
    if (line) this.outputs.say(line);
  }

  private refreshShelf(logic: DepotLogic): void {
    // Le wagon-lettres de l'étagère montre toujours la lettre proposée.
    this.view.setShelf(logic.shelfSlot, logic.shelf, logic.shelfLetter);
  }
}
