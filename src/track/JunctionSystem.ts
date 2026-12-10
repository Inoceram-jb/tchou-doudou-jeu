import { JunctionController, type JunctionEvent, type Side } from './Junction';
import type { TrackStreamer } from './TrackStreamer';

/** Événement d'aiguillage, accompagné de l'identifiant de l'aiguillage concerné. */
export type JunctionNotice = JunctionEvent & { readonly id: number };

/**
 * Relie les aiguillages générés par le `TrackStreamer` au train : un contrôleur par
 * aiguillage en attente, la dernière direction choisie comme défaut (GDD §5.4), et la
 * résolution du streamer au verrouillage. Logique pure.
 */
export class JunctionSystem {
  private controller: JunctionController | null = null;
  private lastSide: Side = 'left';

  constructor(
    private readonly streamer: TrackStreamer,
    private readonly notify: (notice: JunctionNotice) => void,
  ) {}

  /** Aiguillage suivi (de sa création jusqu'à son passage), ou `null`. */
  get active(): JunctionController | null {
    return this.controller;
  }

  update(frontS: number, speed: number): void {
    const pending = this.streamer.pendingJunction;
    if (!this.controller && pending) {
      const { left, right } = pending.branches;
      this.controller = new JunctionController(
        { id: pending.id, s: pending.s, colors: { left: left.color, right: right.color } },
        this.lastSide,
      );
    }
    this.controller?.update(frontS, speed, this.onEvent);
  }

  /** L'aiguillage en attente a disparu (fin de session) : son approche s'annule. */
  cancel(): void {
    const controller = this.controller;
    // Verrouillé : la branche est déjà dans le chemin, le train va la franchir.
    if (!controller || controller.phase === 'locked') return;
    this.controller = null;
    if (controller.phase === 'approaching') {
      this.notify({ type: 'leave', id: controller.info.id });
    }
  }

  /** Croix ou stick : ne fait quelque chose que pendant l'approche. */
  select(side: Side): void {
    this.controller?.select(side, this.onEvent);
  }

  private readonly onEvent = (event: JunctionEvent): void => {
    const controller = this.controller;
    if (!controller) return;
    const id = controller.info.id;
    if (event.type === 'lock') {
      this.lastSide = event.side;
      this.streamer.resolve(event.side);
    }
    if (event.type === 'pass') this.controller = null;
    this.notify({ ...event, id });
  };
}
