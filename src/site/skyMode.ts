/** La nuit de la page d'accueil (addendum 0.5 B3) : de 20 h à 7 h, à l'heure locale du visiteur. */
const NIGHT_FROM = 20;
const NIGHT_UNTIL = 7;

export function isNightAt(date: Date): boolean {
  const h = date.getHours();
  return h >= NIGHT_FROM || h < NIGHT_UNTIL;
}
