/** GDD §9 : les rappels de boutons réapparaissent après 20 s d'inactivité. */
export const REMINDER_IDLE_MS = 20_000;

/** Visibles tant que l'enfant n'a rien fait, masqués quand il joue, de retour s'il s'arrête. */
export function remindersVisible(nowMs: number, lastActionMs: number | null): boolean {
  return lastActionMs === null || nowMs - lastActionMs >= REMINDER_IDLE_MS;
}
