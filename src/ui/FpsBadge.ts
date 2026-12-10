/** Mise à jour de l'affichage (s) : un chiffre lisible, pas un clignotement. */
const REFRESH = 0.5;

/**
 * Compteur d'images par seconde (menu parent, « Afficher les FPS ») : discret, en haut au
 * milieu. Pour le parent : le texte « fps » y est toléré comme dans l'overlay de debug.
 */
export class FpsBadge {
  private readonly root: HTMLDivElement;
  private shown = false;
  private frames = 0;
  private time = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'fps-badge';
    this.root.dataset.testid = 'fps-badge';
    this.root.hidden = true;
    parent.appendChild(this.root);
  }

  get visible(): boolean {
    return this.shown;
  }

  setVisible(on: boolean): void {
    this.shown = on;
    this.root.hidden = !on;
    this.frames = 0;
    this.time = 0;
  }

  /** À chaque image (temps réel). */
  frame(dt: number): void {
    if (!this.shown) return;
    this.frames++;
    this.time += dt;
    if (this.time < REFRESH) return;
    this.root.textContent = `${Math.round(this.frames / this.time)} fps`;
    this.frames = 0;
    this.time = 0;
  }

  dispose(): void {
    this.root.remove();
  }
}
