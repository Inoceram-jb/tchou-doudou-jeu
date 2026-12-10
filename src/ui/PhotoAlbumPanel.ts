import { MAX_PHOTOS, type PhotoRecord } from '../photo/PhotoStore';
import type { GameText } from '../i18n/game';
import { photoFileName } from '../photo/photoFrame';
import './photoAlbum.css';

/** Ce que l'album lit et supprime (`PhotoStore`). */
export interface PhotoAlbumHost {
  /** La plus récente en premier. */
  list(): Promise<PhotoRecord[]>;
  remove(id: number): Promise<void>;
  /** Faux si les photos ne survivront pas à la session (stockage refusé). */
  readonly persistent: boolean;
}

/**
 * L'album des photos-souvenirs (addendum 0.2 §8), dans le menu parent : les dernières photos du
 * copilote, la plus récente en premier ; « Télécharger » (lien `download`) et « Supprimer »
 * (deux appuis : le premier demande confirmation). Le menu parent le parcourt à la manette comme
 * ses réglages (il prend leur place) ; Échap ou B ferment le panneau.
 */
export class PhotoAlbumPanel {
  private readonly root: HTMLDivElement;
  private readonly grid: HTMLElement;
  private readonly note: HTMLElement;
  private readonly text: GameText['photos'];
  private openValue = false;
  private urls: string[] = [];
  /** Rendus demandés : seul le dernier s'affiche (la liste est asynchrone). */
  private renders = 0;

  constructor(
    container: HTMLElement,
    private readonly host: PhotoAlbumHost,
    { photos: t, common }: GameText,
    private readonly closed: () => void,
  ) {
    this.text = t;
    this.root = document.createElement('div');
    this.root.className = 'parent-card photo-album';
    this.root.dataset.testid = 'photo-album';
    this.root.innerHTML = `
      <h2>${t.heading}</h2>
      <p class="parent-help">${t.help}</p>
      <div class="photo-grid" data-testid="photo-grid"></div>
      <p class="parent-help" data-testid="photo-note"></p>
      <div class="parent-actions">
        <button type="button" class="parent-ok" data-action="back" data-testid="photo-back">${common.back}</button>
      </div>`;
    container.appendChild(this.root);
    this.grid = this.root.querySelector('.photo-grid') as HTMLElement;
    this.note = this.root.querySelector('[data-testid="photo-note"]') as HTMLElement;
    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('keydown', this.onKeyDown);
  }

  get open(): boolean {
    return this.openValue;
  }

  show(): void {
    if (this.openValue) return;
    this.openValue = true;
    this.root.classList.add('open');
    void this.render();
  }

  close(): void {
    if (!this.openValue) return;
    this.openValue = false;
    this.root.classList.remove('open');
    this.clear();
    this.closed();
  }

  dispose(): void {
    this.clear();
    this.root.remove();
  }

  private async render(): Promise<void> {
    const render = ++this.renders;
    const photos = await this.host.list().catch(() => []);
    if (!this.openValue || render !== this.renders) return;
    this.clear();
    const t = this.text;
    this.grid.innerHTML =
      photos.length === 0
        ? `<p class="photo-empty" data-testid="photo-empty">${t.empty}</p>`
        : photos.map((p) => this.card(p)).join('');
    const kept = t.kept(MAX_PHOTOS);
    this.note.textContent = this.host.persistent ? kept : `${kept} ${t.notKept}`;
  }

  private card(p: PhotoRecord): string {
    const url = URL.createObjectURL(p.blob);
    this.urls.push(url);
    const at = new Date(p.takenAt);
    const t = this.text;
    const caption = t.caption(at);
    return `<figure class="photo-card" data-testid="photo-card">
      <img src="${url}" alt="${t.alt(caption)}" />
      <figcaption>${caption}</figcaption>
      <div class="photo-actions">
        <a class="parent-secondary" href="${url}" download="${photoFileName(at)}" data-testid="photo-download">${t.download}</a>
        <button type="button" class="parent-danger" data-remove="${p.id}" data-testid="photo-remove">${t.remove}</button>
      </div>
    </figure>`;
  }

  /** Vide la grille et libère les images. */
  private clear(): void {
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.urls = [];
    this.grid.innerHTML = '';
  }

  private readonly onClick = (e: Event): void => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-action="back"]')) {
      this.close();
      return;
    }
    const remove = target.closest<HTMLButtonElement>('button[data-remove]');
    if (!remove) return;
    // Premier appui : confirmation ; second : suppression.
    if (!remove.classList.contains('confirm')) {
      remove.classList.add('confirm');
      remove.textContent = this.text.confirm;
      return;
    }
    remove.disabled = true;
    void this.host
      .remove(Number(remove.dataset.remove))
      .catch(() => undefined)
      .then(() => this.render());
  };

  /** Échap ferme le panneau (pas le menu). */
  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    this.close();
  };
}
