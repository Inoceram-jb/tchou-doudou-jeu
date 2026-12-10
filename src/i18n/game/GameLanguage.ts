import type { Locale } from '../locale';
import { GAME_TEXT, type GameText } from './index';

type Follower = (text: GameText, locale: Locale) => void;

/**
 * La langue de la partie (addendum 1.0 §3). Celle du lancement ; changée dans le menu parent,
 * elle prend effet au dépôt, menu fermé (`update`) : ni textes ni voix ne changent en pleine
 * scène. Les vues la suivent avec `follow`.
 */
export class GameLanguage {
  private current: Locale;
  private readonly followers: Follower[] = [];

  /** `wanted` : la langue voulue (`?lang`, menu parent, navigateur). */
  constructor(private readonly wanted: () => Locale) {
    this.current = wanted();
  }

  get locale(): Locale {
    return this.current;
  }

  get text(): GameText {
    return GAME_TEXT[this.current];
  }

  /** Appelle `apply` tout de suite, puis à chaque changement de langue. */
  follow(apply: Follower): void {
    this.followers.push(apply);
    apply(this.text, this.current);
  }

  /** À chaque image ; `allowed` : au dépôt, menu fermé. */
  update(allowed: boolean): void {
    if (!allowed) return;
    const locale = this.wanted();
    if (locale === this.current) return;
    this.current = locale;
    for (const apply of this.followers) apply(this.text, locale);
  }
}
