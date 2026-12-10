/**
 * La mer (addendum 0.4, jalon C), logique pure : niveaux et règles de l'eau. L'eau est la
 * surface du terrain lui-même : en mer, là où le fond passe sous `SEA_Y`, le maillage du chunk est
 * posé à `SEA_Y` et peint en bleu (`TerrainField.fillChunk`). Au-delà des chunks, le sol de repli
 * monte au même niveau (`Environment`). Hors de la mer, le relief ne descend pas sous −1 m : rien
 * ne change.
 */
export const SEA_Y = -1.6;
/** Fond de la mer, au lieu du plancher commun. */
export const SEA_FLOOR = -6;
/** Plancher commun du relief hors de la mer. */
export const LAND_FLOOR = -1;
/** Un pont de mer se pose sur une voie au moins aussi haute : son tablier passe sur l'eau. */
export const SEA_BRIDGE_MIN_Y = -0.4;
/** La mer n'est proposée qu'à un aiguillage où la voie passe au moins à cette hauteur. */
export const SEA_ENTRY_MIN_Y = -1;
/** L'eau paraît là où la mer pèse au moins autant (et où le fond est sous `SEA_Y`). */
export const WATER_FROM = 0.4;
/** Rien de terrestre ne se pose à moins de 0,3 m au-dessus de l'eau (le bord mouillé). */
export const SHORE_MARGIN = 0.3;

const smooth = (t: number): number => {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x * x * (3 - 2 * x);
};

/**
 * Le fond descend de −1 m à −6 m quand la mer pèse plus de 0,3 : là où elle pèse moins, le sol
 * reste au-dessus de l'eau, et l'eau commence juste là où le fond passe sous `SEA_Y`.
 */
export function seaFloor(wet: number): number {
  return LAND_FLOOR + (SEA_FLOOR - LAND_FLOOR) * smooth((wet - 0.3) / 0.6);
}

/**
 * Sol `h` là où la mer pèse `wet` (0.7 D2, le mur d'eau et le trou). L'eau ne paraît qu'au-delà
 * de `WATER_FROM` : en deçà, un sol creusé sous l'eau (vallée, bassin du port, dessous d'un pont)
 * resterait sec, en contrebas de l'eau voisine. Il remonte donc vers `SEA_Y` à mesure que la mer
 * pèse, et l'atteint dès `SHORE_FROM`, avant le seuil : la terre rejoint l'eau de plain-pied, sans
 * mur ni trou, même au bord d'une vallée profonde. Rien ne change hors de la mer, ni sur l'eau,
 * ni au-dessus d'elle.
 */
export function shoreGround(h: number, wet: number): number {
  if (wet <= 0 || wet >= WATER_FROM || h >= SHORE_Y) return h;
  return h + (SHORE_Y - h) * smooth(wet / SHORE_FROM);
}

/** Poids de la mer à partir duquel un sol sec n'est plus sous l'eau (`shoreGround`). */
const SHORE_FROM = 0.25;
/** Le sol sec remonté s'arrête juste au-dessus de l'eau : le sable du bord. */
const SHORE_Y = SEA_Y + 0.05;

/**
 * Une voie trop basse pour la mer (venue de la montagne, ou près d'une branche de mer non prise)
 * repousse la mer autour d'elle : 0 sur la voie, la mer revient à 46 m. Une voie à 0,85 m
 * au-dessus de l'eau ne repousse rien. Les rails ne sont donc jamais sous l'eau.
 */
export function trackDryFactor(trackY: number, distance: number): number {
  const near = smooth((trackY - SEA_Y - 0.15) / 0.85);
  return near + (1 - near) * smooth((distance - 6) / 40);
}
