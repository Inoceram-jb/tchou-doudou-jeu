import { MAX_NAME_LENGTH, RECORDED_NAME, SAVE_KEY } from '../save/constants';

/** Prénom saisi sur la page (addendum 0.5 A2) : `null` si vide, la sauvegarde ne change pas. */
export function cleanPlayerName(raw: string): string | null {
  return raw.trim().slice(0, MAX_NAME_LENGTH) || null;
}

/**
 * Prénom enregistré, pour pré-remplir le champ ; jamais l'ancien défaut (vie privée, addendum
 * 0.5 §1 : les sauvegardes d'avant la 0.9 l'ont sans l'avoir choisi). Lecture seule et sans les
 * migrations : la page ne charge pas le jeu.
 */
export function savedPlayerName(storage: Pick<Storage, 'getItem'>): string {
  try {
    const data = JSON.parse(storage.getItem(SAVE_KEY) ?? 'null') as {
      settings?: { playerName?: unknown };
    } | null;
    const name = data?.settings?.playerName;
    return typeof name === 'string' && name !== RECORDED_NAME ? name : '';
  } catch {
    return '';
  }
}
