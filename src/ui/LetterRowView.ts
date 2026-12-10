import type { LetterRow } from '../depot/DepotLogic';
import { SLOT_COLORS } from './Hud';
import { rowFades, scrollToShow } from './letterRowScroll';

/**
 * Rangée des lettres au doigt (0.9 D1, maquette validée), sous les pots : quand le dernier
 * wagon est un wagon-lettres, toutes les lettres trouvées, aux couleurs des cases de l'album
 * (`data-pick="letter:<lettre>"`, lues par `TouchSource`) ; celle du dernier wagon est entourée.
 * Trop longue, elle défile sous le doigt (un doigt qui a bougé ne touche pas de lettre), avec un
 * fondu du côté des lettres cachées ; une lettre entourée cachée vient au milieu.
 */
export class LetterRowView {
  readonly el: HTMLElement;
  private readonly track: HTMLElement;
  private readonly resize: ResizeObserver;
  private letters: readonly string[] | null = null;
  private current: string | null = null;
  private drag: { readonly id: number; readonly x: number; readonly scroll: number } | null = null;

  private readonly onDown = (e: PointerEvent): void => {
    this.drag = { id: e.pointerId, x: e.clientX, scroll: this.track.scrollLeft };
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (this.drag?.id !== e.pointerId) return;
    this.track.scrollLeft = this.drag.scroll - (e.clientX - this.drag.x);
    this.fades();
  };

  private readonly onUp = (e: PointerEvent): void => {
    if (this.drag?.id === e.pointerId) this.drag = null;
  };

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'touch-letters';
    this.el.dataset.testid = 'touch-letters';
    this.track = document.createElement('div');
    this.track.className = 'touch-letters-track';
    this.el.appendChild(this.track);
    this.track.addEventListener('pointerdown', this.onDown);
    this.track.addEventListener('pointermove', this.onMove);
    this.track.addEventListener('pointerup', this.onUp);
    this.track.addEventListener('pointercancel', this.onUp);
    // L'écran tourne ou change de taille : les fondus suivent.
    this.resize = new ResizeObserver(() => this.fades());
    this.resize.observe(this.track);
  }

  /** À chaque image ; le DOM ne change que si la rangée change (même objet sinon). */
  update(row: LetterRow | null): void {
    const letters = row?.letters ?? null;
    const rebuilt = letters !== this.letters;
    if (rebuilt) {
      this.letters = letters;
      this.track.innerHTML = (letters ?? [])
        .map(
          (l, i) =>
            `<span class="album-slot filled touch-letter" data-pick="letter:${l}" data-letter="${l}" style="--slot: ${SLOT_COLORS[i % SLOT_COLORS.length]}">${l}</span>`,
        )
        .join('');
      this.el.classList.toggle('on', letters !== null);
    }
    const current = row?.current ?? null;
    if (!rebuilt && current === this.current) return;
    this.current = current;
    for (const tile of this.track.children) {
      tile.classList.toggle('on', (tile as HTMLElement).dataset.letter === current);
    }
    this.show(current);
  }

  dispose(): void {
    this.resize.disconnect();
    this.el.remove();
  }

  /** La lettre entourée, si elle est cachée, vient au milieu. */
  private show(letter: string | null): void {
    const tile = letter ? this.track.querySelector<HTMLElement>(`[data-letter="${letter}"]`) : null;
    const t = this.track;
    if (tile) {
      t.scrollLeft = scrollToShow(t.scrollLeft, tile.offsetLeft, tile.offsetWidth, t.clientWidth, t.scrollWidth);
    }
    this.fades();
  }

  private fades(): void {
    const f = rowFades(this.track.scrollLeft, this.track.scrollWidth, this.track.clientWidth);
    this.el.classList.toggle('fade-left', f.left);
    this.el.classList.toggle('fade-right', f.right);
  }
}
