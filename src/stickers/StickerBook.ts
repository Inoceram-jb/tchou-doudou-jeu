import { STICKERS, type StickerId } from './catalog';

/**
 * Carnet d'autocollants (logique pure) : ceux de la sauvegarde, plus ceux de `?stickers=` pour
 * la partie (jamais sauvegardés, jamais annoncés). Un autocollant ne se gagne qu'une fois.
 */
export class StickerBook {
  private readonly forced: ReadonlySet<StickerId>;

  constructor(
    private readonly saved: () => readonly StickerId[],
    forced: readonly StickerId[],
  ) {
    this.forced = new Set(forced);
  }

  has(id: StickerId): boolean {
    return this.forced.has(id) || this.saved().includes(id);
  }

  /** Possédés, dans l'ordre du catalogue. */
  list(): StickerId[] {
    return STICKERS.filter((id) => this.has(id));
  }

  /** Ceux de `ids` qui sont nouveaux (ni gagnés, ni forcés), chacun une fois. */
  newOnes(ids: Iterable<StickerId>): StickerId[] {
    const fresh = new Set<StickerId>();
    for (const id of ids) if (!this.has(id)) fresh.add(id);
    return [...fresh];
  }
}
