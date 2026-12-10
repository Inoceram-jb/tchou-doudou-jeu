import { pageOf, stickersOf, type StickerId, type StickerPage } from './catalog';

/** L'autocollant est-il dans le carnet (gagné, ou forcé par `?stickers=`) ? */
export type Owns = (id: StickerId) => boolean;

export interface AlbumSlot {
  readonly id: StickerId;
  readonly owned: boolean;
}

/** Une page de l'album (addendum 0.3 §7) : ses cases, et l'étoile dorée si elle est complète. */
export interface AlbumPage {
  readonly page: StickerPage;
  readonly slots: readonly AlbumSlot[];
  readonly complete: boolean;
}

/** Ouverture du livre, même page, ou sens où la page tourne. */
export type PageTurn = 'open' | 'same' | 'next' | 'prev';

/** Sens du changement de page (les pages bouclent) : du côté le plus court, pour N pages. */
export function pageTurn<P extends string>(pages: readonly P[], from: P | null, to: P): PageTurn {
  if (from === null) return 'open';
  if (from === to) return 'same';
  const n = pages.length;
  const step = (pages.indexOf(to) - pages.indexOf(from) + n) % n;
  return step <= n / 2 ? 'next' : 'prev';
}

export function albumPage(page: StickerPage, owns: Owns): AlbumPage {
  const slots = stickersOf(page).map((id) => ({ id, owned: owns(id) }));
  return { page, slots, complete: slots.every((s) => s.owned) };
}

/**
 * Fêtes de page (logique pure) : un gain qui complète une page la fête, mais seulement une fois
 * la notification de son dernier autocollant finie (l'enfant le voit se coller, puis la fête).
 * Une page déjà complète au chargement, ou complétée par `?stickers=` seul, ne se fête pas.
 */
export class PageParties {
  /** Autocollant qui complète une page → la page à fêter après sa notification. */
  private readonly waiting = new Map<StickerId, StickerPage>();

  /** `fresh` : autocollants tout juste gagnés (déjà dans le carnet que lit `owns`). */
  earned(fresh: readonly StickerId[], owns: Owns): void {
    for (const page of new Set(fresh.map(pageOf))) {
      if (!albumPage(page, owns).complete) continue;
      const last = fresh.filter((id) => pageOf(id) === page).at(-1) as StickerId;
      this.waiting.set(last, page);
    }
  }

  /** La notification de `id` est finie : la page qu'il vient de compléter, à fêter. */
  shown(id: StickerId): StickerPage | null {
    const page = this.waiting.get(id) ?? null;
    this.waiting.delete(id);
    return page;
  }
}
