import { clickOn, queueClick, type Click } from './MouseSource';
import { SwipeTracker, type SwipeMode, type TrackedGesture } from './SwipeTracker';

/**
 * Un geste du doigt, lu à chaque image (dépôt et album, addendum 0.8 C) : un toucher du monde
 * (au lever du doigt), d'un élément `data-pick` (sa clé), ou un glissé d'un pas.
 */
export type TouchGesture =
  | { readonly kind: 'tap'; readonly click: Click }
  | { readonly kind: 'pick'; readonly key: string }
  | { readonly kind: 'swipe'; readonly dir: 1 | -1 };

/** Ce que touchait un doigt suivi : la clé de son élément `data-pick`, ou le point du monde. */
interface Touched {
  readonly pick: string | null;
  readonly click: Click | null;
}

/** Au plus quelques gestes en attente. */
const MAX_GESTURES = 4;

/**
 * Le doigt (addendum 0.8 §3), appareil de J1. Un doigt posé sur une commande de l'écran
 * (élément `data-touch`, contrôle virtuel de `P1_TOUCH`) l'enfonce jusqu'à ce qu'il se lève ;
 * plusieurs doigts sont suivis par `pointerId`, et un appui très bref reste visible pendant un
 * pas, comme au clavier. Un doigt posé sur le monde (`world`, le canvas) le touche tout de suite
 * (sur la voie) ; il est aussi suivi, comme sur un élément `data-pick` ou `data-swipe`, jusqu'à ce
 * qu'il se lève : un toucher ou des glissés (`gestures`, au dépôt). Toute la page est écoutée :
 * n'importe quel toucher compte pour le mode tactile. Le stylet compte comme un doigt ; la souris
 * reste au copilote (`MouseSource`).
 */
export class TouchSource {
  /** Doigt posé → contrôle qu'il enfonce. */
  private readonly pointers = new Map<number, string>();
  private readonly tapped = new Set<string>();
  private readonly snapshotSet = new Set<string>();
  private readonly pending: Click[] = [];
  private readonly tracker = new SwipeTracker<Touched>();
  private readonly tracked: TrackedGesture<Touched>[] = [];
  private readonly gestures: TouchGesture[] = [];
  private touched = false;

  private readonly onDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') return;
    this.touched = true;
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-touch]') : null;
    const control = el?.dataset.touch;
    if (control) {
      this.pointers.set(e.pointerId, control);
      this.tapped.add(control);
      return;
    }
    const onWorld = this.world !== null && e.target === this.world;
    const click = onWorld ? clickOn(e, this.world as Element) : null;
    if (onWorld) queueClick(this.pending, click);
    this.follow(e, click);
  };

  private readonly onMove = (e: PointerEvent): void => {
    this.tracker.move(e.pointerId, e.clientX, e.clientY, this.tracked);
    this.flush();
  };

  private readonly onUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    this.tracker.up(e.pointerId, e.clientX, e.clientY, this.tracked);
    this.flush();
  };

  private readonly onCancel = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    this.tracker.cancel(e.pointerId);
  };

  /** Écran verrouillé, appel (addendum 0.8 D) : les doigts posés ne se lèveront pas, on les oublie. */
  private readonly onHidden = (): void => {
    if (this.target.document.visibilityState !== 'hidden') return;
    this.pointers.clear();
    this.tracker.cancelAll();
  };

  constructor(
    private readonly target: Window,
    private readonly world: Element | null,
  ) {
    // Capture : un panneau qui arrête la propagation ne cache pas ses touchers.
    target.addEventListener('pointerdown', this.onDown, { capture: true });
    target.addEventListener('pointermove', this.onMove, { capture: true });
    target.addEventListener('pointerup', this.onUp, { capture: true });
    target.addEventListener('pointercancel', this.onCancel, { capture: true });
    target.document.addEventListener('visibilitychange', this.onHidden);
  }

  /** Un appui d'un pas sur ce contrôle, sans doigt : celui du levier (`NotchLever`). */
  tap(control: string): void {
    this.tapped.add(control);
  }

  /** Contrôles enfoncés depuis le dernier appel (ensemble réutilisé). */
  snapshot(): ReadonlySet<string> {
    this.snapshotSet.clear();
    for (const c of this.pointers.values()) this.snapshotSet.add(c);
    for (const c of this.tapped) this.snapshotSet.add(c);
    this.tapped.clear();
    return this.snapshotSet;
  }

  /** Touchers du monde depuis le dernier appel (le tableau est vidé). */
  take(out: Click[]): Click[] {
    out.length = 0;
    out.push(...this.pending);
    this.pending.length = 0;
    return out;
  }

  /** Gestes finis depuis le dernier appel (le tableau est vidé). */
  takeGestures(out: TouchGesture[]): TouchGesture[] {
    out.length = 0;
    out.push(...this.gestures);
    this.gestures.length = 0;
    return out;
  }

  /** Un doigt s'est-il posé depuis le dernier appel ? */
  takeActivity(): boolean {
    const touched = this.touched;
    this.touched = false;
    return touched;
  }

  dispose(): void {
    this.target.removeEventListener('pointerdown', this.onDown, { capture: true });
    this.target.removeEventListener('pointermove', this.onMove, { capture: true });
    this.target.removeEventListener('pointerup', this.onUp, { capture: true });
    this.target.removeEventListener('pointercancel', this.onCancel, { capture: true });
    this.target.document.removeEventListener('visibilitychange', this.onHidden);
  }

  /**
   * Suit un doigt posé sur le monde, ou sur un élément `data-pick` (sa clé ; vide : rien) ou
   * `data-swipe` (`once` : une page par geste). Le pas d'un glissé : 12 % de la largeur, 60 px au
   * moins (une loco de la plaque).
   */
  private follow(e: PointerEvent, click: Click | null): void {
    const target = e.target instanceof Element ? e.target : null;
    const pickEl = target?.closest<HTMLElement>('[data-pick]') ?? null;
    const swipeEl = target?.closest<HTMLElement>('[data-swipe]') ?? null;
    if (!click && !pickEl && !swipeEl) return;
    const mode: SwipeMode = swipeEl?.dataset.swipe === 'once' ? 'once' : swipeEl || click ? 'repeat' : 'none';
    const step = Math.max(60, this.target.innerWidth * 0.12);
    const pick = pickEl ? (pickEl.dataset.pick ?? '') : null;
    this.tracker.down(e.pointerId, e.clientX, e.clientY, mode, step, { pick, click });
  }

  private flush(): void {
    for (const g of this.tracked) {
      const gesture = toGesture(g);
      if (!gesture) continue;
      if (this.gestures.length >= MAX_GESTURES) this.gestures.shift();
      this.gestures.push(gesture);
    }
    this.tracked.length = 0;
  }
}

function toGesture(g: TrackedGesture<Touched>): TouchGesture | null {
  if (g.kind === 'swipe') return g;
  const { pick, click } = g.payload;
  if (pick !== null) return pick ? { kind: 'pick', key: pick } : null;
  return click ? { kind: 'tap', click } : null;
}
