import type { SurpriseId } from '../unlocks/UnlockRules';
import './surpriseCard.css';

/** Présentation de chaque surprise : l'objet et un petit badge (aucun texte). */
const LOOK: Readonly<Record<SurpriseId, { readonly main: string; readonly badge: string }>> = {
  starLoco: { main: '🚂', badge: '⭐' },
  rainbowWagon: { main: '🚃', badge: '🌈' },
  cityFireworks: { main: '🎆', badge: '🏙️' },
  duckWhistle: { main: '🦆', badge: '🎵' },
  hats: { main: '🎩', badge: '👑' },
  rainbowTrack: { main: '🛤️', badge: '🌈' },
  candyLand: { main: '🍭', badge: '🍬' },
};

/**
 * Carte de la cinématique de surprise (GDD §12, 5 s) : une grande pastille crème qui
 * rebondit au milieu de l'écran avec l'objet débloqué, des étincelles autour. Les confettis
 * et la voix « Surprise ! » sont joués à côté.
 */
export class SurpriseCard {
  private readonly root: HTMLDivElement;
  private readonly main: HTMLElement;
  private readonly badge: HTMLElement;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'surprise-card';
    this.root.dataset.testid = 'surprise-card';
    this.root.innerHTML = `
      <div class="surprise-disc">
        <span class="surprise-spark s1 emoji">✨</span>
        <span class="surprise-spark s2 emoji">✨</span>
        <span class="surprise-spark s3 emoji">✨</span>
        <span class="surprise-main emoji"></span>
        <span class="surprise-badge emoji"></span>
      </div>`;
    this.main = this.root.querySelector('.surprise-main') as HTMLElement;
    this.badge = this.root.querySelector('.surprise-badge') as HTMLElement;
    parent.appendChild(this.root);
  }

  show(id: SurpriseId): void {
    this.main.textContent = LOOK[id].main;
    this.badge.textContent = LOOK[id].badge;
    this.root.dataset.surprise = id;
    this.root.classList.remove('show');
    // Relance l'animation même si la carte était déjà là.
    void this.root.offsetWidth;
    this.root.classList.add('show');
  }

  hide(): void {
    this.root.classList.remove('show');
    delete this.root.dataset.surprise;
  }

  dispose(): void {
    this.root.remove();
  }
}
