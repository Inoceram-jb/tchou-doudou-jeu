import './photoFlash.css';

/** Durée de vie de la vignette (s'accorde avec `photo-fly` dans `photoFlash.css`). */
const THUMB_MS = 1600;

/**
 * Retour de la photo pour l'enfant (addendum 0.2 §8) : un flash blanc, puis la photo encadrée,
 * qui s'arrête un instant au milieu de l'écran et file vers la pastille 📷 du copilote (ou le
 * coin en haut à droite).
 */
export class PhotoFlash {
  private readonly flash: HTMLDivElement;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(private readonly parent: HTMLElement) {
    this.flash = document.createElement('div');
    this.flash.className = 'photo-flash';
    parent.appendChild(this.flash);
  }

  play(photo: HTMLCanvasElement): void {
    this.flash.classList.remove('on');
    // Relance l'animation CSS même si la classe était déjà là.
    void this.flash.offsetWidth;
    this.flash.classList.add('on');

    const to = this.target();
    photo.className = 'photo-thumb';
    photo.dataset.testid = 'photo-thumb';
    photo.style.setProperty('--to-x', `${to.x - window.innerWidth / 2}px`);
    photo.style.setProperty('--to-y', `${to.y - window.innerHeight / 2}px`);
    this.parent.appendChild(photo);
    const timer = setTimeout(() => {
      photo.remove();
      this.timers.delete(timer);
    }, THUMB_MS);
    this.timers.add(timer);
  }

  dispose(): void {
    for (const t of this.timers) clearTimeout(t);
    for (const el of this.parent.querySelectorAll('.photo-thumb')) el.remove();
    this.flash.remove();
  }

  /** Centre de la pastille 📷 du HUD copilote, ou le coin en haut à droite. */
  private target(): { x: number; y: number } {
    const slot = this.parent.querySelector('.copilot-slot[data-action="COPILOT_PHOTO"]');
    const r = slot?.getBoundingClientRect();
    if (r && r.width > 0) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return { x: window.innerWidth - 40, y: 40 };
  }
}
