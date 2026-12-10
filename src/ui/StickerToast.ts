import type { StickerId } from '../stickers/catalog';
import './stickerToast.css';

/** Image de l'autocollant (`npm run stickers`, ou un dessin déposé sous le même nom). */
export const stickerUrl = (id: StickerId): string =>
  `${import.meta.env.BASE_URL}stickers/${id}.webp`;

/**
 * Notification d'un autocollant gagné (addendum 0.3 §6) : il se colle dans le coin bas gauche,
 * au-dessus des crans, puis s'efface (2 s, `stickerToast.css`). Hors de `Hud` ; rien ne reste.
 */
export class StickerToast {
  private readonly root: HTMLDivElement;
  private readonly body: HTMLElement;
  private readonly img: HTMLImageElement;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'sticker-toast';
    this.root.dataset.testid = 'sticker-toast';
    this.root.innerHTML = `
      <div class="sticker-toast-body">
        <img class="sticker-toast-img" alt="" draggable="false">
        <span class="sticker-toast-shine"></span>
      </div>`;
    this.body = this.root.querySelector('.sticker-toast-body') as HTMLElement;
    this.img = this.root.querySelector('.sticker-toast-img') as HTMLImageElement;
    parent.appendChild(this.root);
  }

  show(id: StickerId): void {
    const url = stickerUrl(id);
    this.img.src = url;
    this.body.style.setProperty('--sticker', `url("${url}")`);
    this.root.dataset.sticker = id;
    this.root.classList.remove('show');
    // Relance l'animation même si la notification était déjà là.
    void this.root.offsetWidth;
    this.root.classList.add('show');
  }

  hide(): void {
    this.root.classList.remove('show');
    delete this.root.dataset.sticker;
  }

  dispose(): void {
    this.root.remove();
  }
}
