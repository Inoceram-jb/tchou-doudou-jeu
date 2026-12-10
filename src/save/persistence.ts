/** La sauvegarde est-elle à l'abri du ménage du navigateur ? `pending` : on le lui demande. */
export type Persistence = 'pending' | 'persisted' | 'denied' | 'unsupported';

/** Ce qu'il faut de `navigator.storage`. */
export interface PersistentStorage {
  persisted(): Promise<boolean>;
  persist(): Promise<boolean>;
}

/**
 * Demande au navigateur de ne pas effacer la sauvegarde (addendum 0.8 §1 ; Safari efface un
 * site non installé après 7 jours sans visite). Refusé : le menu parent conseillera
 * d'installer le jeu (jalon C). Jamais d'exception.
 */
export async function requestPersistence(
  storage: PersistentStorage | undefined,
): Promise<Persistence> {
  if (!storage?.persist) return 'unsupported';
  try {
    if (await storage.persisted()) return 'persisted';
    return (await storage.persist()) ? 'persisted' : 'denied';
  } catch {
    return 'denied';
  }
}
