/** Délai entre le boing du butoir et « On repart en avant ? » (addendum 0.8.1 A2). */
export const BACK_FORWARD_DELAY_S = 1;

/**
 * Après le butoir : « Avance » clignote jusqu'au prochain appui sur A, et la voix part un peu
 * après le boing, sauf si l'enfant est déjà reparti. Temps simulé, à pas fixe.
 */
export class BufferStopPrompt {
  private hintValue = false;
  /** Secondes avant la voix ; `null` : pas de voix en attente. */
  private voiceIn: number | null = null;

  get hint(): boolean {
    return this.hintValue;
  }

  /** Le train a touché le butoir. */
  hit(): void {
    this.hintValue = true;
    this.voiceIn = BACK_FORWARD_DELAY_S;
  }

  /** Appui sur A : l'enfant repart, plus d'indice ni de voix. */
  accelerate(): void {
    this.hintValue = false;
    this.voiceIn = null;
  }

  /** Vrai une seule fois, quand la voix doit partir. */
  update(dt: number): boolean {
    if (this.voiceIn === null) return false;
    this.voiceIn -= dt;
    if (this.voiceIn > 1e-9) return false;
    this.voiceIn = null;
    return true;
  }
}
