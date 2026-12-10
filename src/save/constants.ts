/**
 * Constantes de la sauvegarde, sans dépendance : la page d'accueil (addendum 0.5) les lit sans
 * charger le jeu. `schema.ts` les réexporte.
 */
/** GDD §14 : une seule clé `localStorage`, JSON versionné. */
export const SAVE_KEY = 'petit-train.save';
/** Version du JSON (voir `migrations.ts`). */
export const SCHEMA_VERSION = 8;
/** Nouvelle partie : sans prénom (addendum 0.9 §3.3) ; le parent le saisit (page, menu parent). */
export const DEFAULT_PLAYER_NAME = '';
/**
 * Le prénom n'est jamais codé en dur ailleurs : celui des clips de voix enregistrés, qui était le
 * défaut des sauvegardes d'avant la 0.9 (elles le gardent).
 */
export const RECORDED_NAME = 'Daniel';
export const MAX_NAME_LENGTH = 24;
