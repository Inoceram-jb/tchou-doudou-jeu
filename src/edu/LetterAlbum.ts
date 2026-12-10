/** Les 26 lettres, dans l'ordre. */
export const ALPHABET: readonly string[] = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

const LIGATURES: Readonly<Record<string, string>> = { Æ: 'AE', Œ: 'OE', ß: 'SS' };

/** Sans prénom, lettres de l'alphabet à trouver pour le premier palier (`firstGoal`). */
export const NO_NAME_FIRST_GOAL = 6;

/**
 * Lettres du prénom pour l'album (plan M5.2) : majuscules, accents retirés, ligatures
 * dépliées, tirets, espaces et tout ce qui n'est pas une lettre latine ignorés. Les lettres en
 * double restent des cases distinctes. La voix, elle, garde le prénom intact.
 */
export function nameLetters(name: string): string[] {
  const upper = [...name.toUpperCase()].map((c) => LIGATURES[c] ?? c).join('');
  const plain = upper.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return [...plain].filter((c) => c >= 'A' && c <= 'Z');
}

export type AlbumId = 'name' | 'rest';

/** Prochaine lettre à offrir (ballon-lettre) : son album et sa case. */
export interface NextLetter {
  readonly letter: string;
  readonly album: AlbumId;
  readonly slot: number;
}

export interface Collected extends NextLetter {
  /** L'album vient d'être complété. */
  readonly completed: boolean;
}

/**
 * Les deux albums de lettres (GDD §10.2, §9) : d'abord les lettres du prénom dans l'ordre
 * (D, A, N, I, E, L), puis le reste de l'alphabet, par ordre alphabétique. La collecte suit
 * cet ordre. Changer de prénom recalcule l'album 1 (les lettres déjà trouvées comptent si
 * elles commencent le nouveau prénom) et l'album 2 (les lettres du nouveau prénom en sortent).
 */
export class LetterAlbum {
  readonly nameSlots: readonly string[];
  readonly restSlots: readonly string[];
  private filled: number;
  private readonly rest: Set<string>;

  constructor(name: string, savedName: readonly string[], savedRest: readonly string[]) {
    this.nameSlots = nameLetters(name);
    const inName = new Set(this.nameSlots);
    this.restSlots = ALPHABET.filter((l) => !inName.has(l));
    let n = 0;
    while (n < this.nameSlots.length && savedName[n] === this.nameSlots[n]) n++;
    this.filled = n;
    this.rest = new Set(savedRest.filter((l) => ALPHABET.includes(l)));
  }

  /** Cases de l'album 1 déjà remplies (au début du prénom). */
  get nameFilled(): number {
    return this.filled;
  }

  get nameComplete(): boolean {
    return this.filled >= this.nameSlots.length;
  }

  /**
   * Premier palier (loco Étoile) : le prénom complet ; sans lettre de prénom, autant de lettres
   * de l'alphabet qu'un prénom moyen (addendum 0.9 §3.3).
   */
  get firstGoal(): boolean {
    return this.nameSlots.length > 0 ? this.nameComplete : this.rest.size >= NO_NAME_FIRST_GOAL;
  }

  get restComplete(): boolean {
    return this.restSlots.every((l) => this.rest.has(l));
  }

  restFilled(letter: string): boolean {
    return this.rest.has(letter);
  }

  /** La lettre à offrir maintenant, ou `null` quand les deux albums sont complets. */
  next(): NextLetter | null {
    if (!this.nameComplete) {
      return { letter: this.nameSlots[this.filled] as string, album: 'name', slot: this.filled };
    }
    const slot = this.restSlots.findIndex((l) => !this.rest.has(l));
    return slot < 0 ? null : { letter: this.restSlots[slot] as string, album: 'rest', slot };
  }

  /** Collecte `letter` si c'est son tour ; `null` sinon (rien ne change). */
  collect(letter: string): Collected | null {
    const next = this.next();
    if (!next || next.letter !== letter) return null;
    if (next.album === 'name') {
      this.filled++;
      return { ...next, completed: this.nameComplete };
    }
    this.rest.add(letter);
    return { ...next, completed: this.restComplete };
  }

  /** Forme sauvegardée (`progress.nameLetters`, `progress.alphabet`). */
  save(): { nameLetters: string[]; alphabet: string[] } {
    return {
      nameLetters: this.nameSlots.slice(0, this.filled),
      alphabet: ALPHABET.filter((l) => this.rest.has(l)),
    };
  }

  /** Lettres trouvées, sans doublon : celles du prénom d'abord (wagon-lettres du dépôt). */
  collected(): string[] {
    const out = new Set(this.nameSlots.slice(0, this.filled));
    for (const l of ALPHABET) if (this.rest.has(l)) out.add(l);
    return [...out];
  }
}
