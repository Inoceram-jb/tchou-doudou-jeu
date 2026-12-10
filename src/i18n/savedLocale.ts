import { SAVE_KEY, SCHEMA_VERSION } from '../save/constants';
import { isLocale, type Locale } from './locale';

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

function readSave(storage: Pick<Storage, 'getItem'>): Raw | null {
  try {
    const data: unknown = JSON.parse(storage.getItem(SAVE_KEY) ?? 'null');
    return isObject(data) ? data : null;
  } catch {
    return null;
  }
}

/** Langue choisie, lue par la page sans les migrations ; `null` : automatique. */
export function savedLocale(storage: Pick<Storage, 'getItem'>): Locale | null {
  const settings = readSave(storage)?.settings;
  const locale = isObject(settings) ? settings.locale : null;
  return isLocale(locale) ? locale : null;
}

/**
 * Enregistre le choix fait sur la page, sans toucher au reste ni à la version (le jeu migrera).
 * Une sauvegarde neuve porte la version courante : d'une version plus ancienne, des réglages
 * sans prénom recevraient l'ancien prénom par défaut (migration 7).
 */
export function saveLocale(storage: Pick<Storage, 'getItem' | 'setItem'>, locale: Locale): void {
  const save = readSave(storage) ?? { schemaVersion: SCHEMA_VERSION };
  const settings = isObject(save.settings) ? save.settings : {};
  try {
    storage.setItem(SAVE_KEY, JSON.stringify({ ...save, settings: { ...settings, locale } }));
  } catch {
    // Stockage refusé : le choix vaut pour cette visite.
  }
}
