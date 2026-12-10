import type { CopilotDevice } from '../save/schema';
import type { Slot } from './actions';

export type SlotChange =
  | { readonly kind: 'assigned'; readonly slot: Slot; readonly pad: number }
  | { readonly kind: 'lost'; readonly slot: Slot; readonly pad: number }
  | { readonly kind: 'restored'; readonly slot: Slot; readonly pad: number };

/**
 * Attribution des manettes aux joueurs (GDD §3.4).
 * - La première manette qui touche un bouton de jeu devient J1 (`claimsPlayer1` : A, B, X,
 *   Y, croix, stick gauche, Menu) ; le clavier est le J1 de secours.
 * - Si la manette J1 se déconnecte, J1 est « perdu » (le train ralentit, une icône pulse)
 *   jusqu'au retour de cette manette, jusqu'à ce qu'une autre manette touche un bouton, ou
 *   jusqu'à une action au clavier (J1 de secours) : le joueur a repris la main. Dans ce
 *   dernier cas, la manette perdue reste attendue et reprend J1 dès son retour.
 * - Copilote (J2, GDD §11), choisi dans le menu parent : `pad2` = la manette suivante qui
 *   touche un bouton (jamais celle de J1 ; perdue et reprise sans arrêter le train) ;
 *   `keyboard` = le pavé numérique et la souris ; le reste du clavier reste à J1 (un clavier,
 *   deux joueurs : recette M6).
 */
export class PlayerSlots {
  private p1Pad: number | null = null;
  private lostPad: number | null = null;
  /** La manette J1 est perdue mais le clavier a repris la main. */
  private coveredByKeyboard = false;
  private copilotValue: CopilotDevice = 'off';
  private p2Pad: number | null = null;
  private lostP2Pad: number | null = null;

  get copilot(): CopilotDevice {
    return this.copilotValue;
  }

  /** Périphérique du copilote (menu parent). La manette 2 est libérée s'il change. */
  setCopilot(device: CopilotDevice): void {
    if (device === this.copilotValue) return;
    this.copilotValue = device;
    this.p2Pad = null;
    this.lostP2Pad = null;
  }

  update(
    connected: ReadonlySet<number>,
    /** Cette manette demande-t-elle à jouer (bouton de jeu enfoncé) ? */
    wantsToPlay: (pad: number) => boolean,
    onChange: (change: SlotChange) => void,
    /** Cette manette demande-t-elle à être copilote (bouton enfoncé) ? */
    wantsToCopilot: (pad: number) => boolean = () => false,
  ): void {
    this.updateP1(connected, wantsToPlay, onChange);
    if (this.copilotValue === 'pad2') this.updateP2(connected, wantsToCopilot, onChange);
  }

  /** À appeler quand le clavier produit une action de J1. */
  keyboardActivity(onChange: (change: SlotChange) => void): void {
    if (this.lostPad === null || this.coveredByKeyboard) return;
    this.coveredByKeyboard = true;
    onChange({ kind: 'restored', slot: 'P1', pad: this.lostPad });
  }

  slotForPad(pad: number): Slot | null {
    if (pad === this.p1Pad) return 'P1';
    if (pad === this.p2Pad) return 'P2';
    return null;
  }

  /** Le pavé numérique : au copilote en mode `keyboard`, sinon à J1 comme tout le clavier. */
  slotForNumpad(): Slot {
    return this.copilotValue === 'keyboard' ? 'P2' : 'P1';
  }

  get isP1Lost(): boolean {
    return this.lostPad !== null && !this.coveredByKeyboard;
  }

  get p1PadIndex(): number | null {
    return this.p1Pad;
  }

  get p2PadIndex(): number | null {
    return this.p2Pad;
  }

  /** Le copilote a un périphérique prêt (manette 2 attribuée, ou le pavé numérique). */
  get p2Present(): boolean {
    if (this.copilotValue === 'keyboard') return true;
    return this.copilotValue === 'pad2' && this.p2Pad !== null;
  }

  private updateP1(
    connected: ReadonlySet<number>,
    wantsToPlay: (pad: number) => boolean,
    onChange: (change: SlotChange) => void,
  ): void {
    if (this.p1Pad !== null && !connected.has(this.p1Pad)) {
      this.lostPad = this.p1Pad;
      this.p1Pad = null;
      this.coveredByKeyboard = false;
      onChange({ kind: 'lost', slot: 'P1', pad: this.lostPad });
      return;
    }
    if (this.p1Pad !== null) return;

    if (this.lostPad !== null && connected.has(this.lostPad)) {
      this.claimP1(this.lostPad, onChange);
      return;
    }
    for (const pad of sorted(connected)) {
      if (this.isCopilotPad(pad)) continue;
      if (wantsToPlay(pad)) {
        this.claimP1(pad, onChange);
        return;
      }
    }
  }

  private updateP2(
    connected: ReadonlySet<number>,
    wantsToCopilot: (pad: number) => boolean,
    onChange: (change: SlotChange) => void,
  ): void {
    if (this.p2Pad !== null && !connected.has(this.p2Pad)) {
      this.lostP2Pad = this.p2Pad;
      this.p2Pad = null;
      onChange({ kind: 'lost', slot: 'P2', pad: this.lostP2Pad });
      return;
    }
    if (this.p2Pad !== null) return;
    if (this.lostP2Pad !== null && connected.has(this.lostP2Pad)) {
      this.p2Pad = this.lostP2Pad;
      this.lostP2Pad = null;
      onChange({ kind: 'restored', slot: 'P2', pad: this.p2Pad });
      return;
    }
    // J2 arrive après J1 : la manette de J1 (ou celle qu'on attend) n'est jamais copilote.
    if (this.p1Pad === null && this.lostPad === null) return;
    for (const pad of sorted(connected)) {
      if (pad === this.p1Pad || pad === this.lostPad) continue;
      if (wantsToCopilot(pad)) {
        this.p2Pad = pad;
        onChange({ kind: 'assigned', slot: 'P2', pad });
        return;
      }
    }
  }

  private isCopilotPad(pad: number): boolean {
    return pad === this.p2Pad || pad === this.lostP2Pad;
  }

  private claimP1(pad: number, onChange: (change: SlotChange) => void): void {
    const wasLost = this.lostPad !== null;
    this.p1Pad = pad;
    this.lostPad = null;
    this.coveredByKeyboard = false;
    onChange({ kind: wasLost ? 'restored' : 'assigned', slot: 'P1', pad });
  }
}

const sorted = (pads: ReadonlySet<number>): number[] => [...pads].sort((a, b) => a - b);
