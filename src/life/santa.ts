import type { Rng } from '../core/Rng';

const DEG = Math.PI / 180;

/**
 * Le Père Noël (addendum 0.8.1, jalon B) : un événement rare de la nuit du jeu, pendant la
 * période de Noël. Son traîneau traverse le ciel en passant devant la Lune.
 */
export const SANTA = {
  /** Chance qu'il passe, tirée au début de chaque nuit du jeu. */
  chance: 0.5,
  /** Délai (s) entre le début de la nuit et son passage : la Lune est alors bien levée. */
  delay: [10, 45] as const,
  /** Distance à la caméra (m) : devant la Lune (`SKY_BODY_DISTANCE`, 270 m). */
  distance: 230,
  /** Il reste à l'écran… (s), de son entrée à sa sortie (0.8.1 B : 12 s ; 9,5 s avant). */
  crossing: 12,
  /** Tout entier hors de l'image au départ et à la sortie, avec cette marge (rad). */
  margin: 2 * DEG,
  /** Il monte vers la Lune : au départ, il est plus bas qu'elle de… (rad). */
  rise: 3 * DEG,
  /**
   * Petites vagues du vol : amplitude et longueur (rad) ; au droit de la Lune, il est au centre.
   * 0,4° avant : il basculait de ±6°, « balancier un peu fort ».
   */
  bob: 0.2 * DEG,
  waveLength: 24 * DEG,
  /** « Ho ! Ho ! Ho ! Joyeux Noël ! » au bout de… (s) : le Père Noël est alors dans l'image. */
  helloAt: 2.5,
  /** Il répond « Ho ! Ho ! Ho ! » au sifflet, juste après lui (s). */
  answerAfter: 0.5,
} as const;

/** Un passage du Père Noël (son trajet se cale sur l'image au départ : `santaRoute`). */
export interface SantaFlight {
  readonly type: 'santa';
}

/** Du 7 décembre au 7 janvier inclus (Noël orthodoxe), à l'heure de l'appareil. */
export function isSantaSeason(date: Date): boolean {
  const day = date.getDate();
  switch (date.getMonth()) {
    case 11:
      return day >= 7;
    case 0:
      return day <= 7;
    default:
      return false;
  }
}

/**
 * Les nuits du Père Noël, logique pure : au début de chaque nuit du jeu, s'il est de saison,
 * une chance sur deux qu'il passe, un peu plus tard. Il attend ensuite d'avoir sa place
 * (`came`) ; la nuit finie, il ne vient plus. Sous-flux `santa` : les autres tirages ne bougent pas.
 */
export class SantaNights {
  private wasNight = false;
  /** Son passage de cette nuit et le délai qui reste (s), ou `null` : pas cette nuit. */
  private tonight: { wait: number; readonly flight: SantaFlight } | null = null;

  constructor(private readonly rng: Rng) {}

  /**
   * `night` : nuit du jeu ; `season` : la date est-elle dans la période (lue au début de la
   * nuit). Le passage, tant que le Père Noël doit passer maintenant, sinon `null`.
   */
  update(dt: number, night: boolean, season: () => boolean): SantaFlight | null {
    if (night && !this.wasNight && season() && this.rng.chance(SANTA.chance)) {
      this.tonight = { wait: this.rng.range(...SANTA.delay), flight: this.flight() };
    }
    this.wasNight = night;
    if (!night) this.tonight = null;
    const tonight = this.tonight;
    if (!tonight) return null;
    tonight.wait -= dt;
    return tonight.wait <= 0 ? tonight.flight : null;
  }

  /** Il est passé : plus rien cette nuit. */
  came(): void {
    this.tonight = null;
  }

  /** Un passage (debug `?event=santa`, ou celui de la nuit). */
  flight(): SantaFlight {
    return FLIGHT;
  }
}

const FLIGHT: SantaFlight = { type: 'santa' };

/** Le trajet d'un passage, calé sur l'image au départ. */
export interface SantaRoute {
  /** Sens de la traversée : +1 vers la droite de l'image, du côté de la Lune. */
  readonly side: 1 | -1;
  /** Écarts d'azimut à la Lune (rad, ≥ 0) : d'où il part, où il sort de l'image. */
  readonly enter: number;
  readonly exit: number;
  /** Vitesse angulaire (rad/s) et durée du passage (s). */
  readonly speed: number;
  readonly seconds: number;
}

/** L'attelage vu de la caméra (rad) : jusqu'où il va devant le Père Noël, et derrière lui. */
export interface SantaReach {
  readonly ahead: number;
  readonly behind: number;
}

/**
 * Il entre par le bord de l'image opposé à la Lune, la traverse à vitesse constante, passe
 * devant elle et sort de l'autre côté ; tout entier hors de l'image au départ et à la fin.
 * `moonX` : la Lune dans l'image (−1 à 1) ; `halfFov` : demi-ouverture horizontale (rad).
 */
export function santaRoute(moonX: number, halfFov: number, reach: SantaReach): SantaRoute {
  const offset = Math.atan(Math.abs(moonX) * Math.tan(halfFov));
  const enter = halfFov + offset + reach.ahead + SANTA.margin;
  const exit = Math.max(0, halfFov - offset) + reach.behind + SANTA.margin;
  const speed = (2 * halfFov + reach.ahead + reach.behind) / SANTA.crossing;
  return { side: moonX < 0 ? -1 : 1, enter, exit, speed, seconds: (enter + exit) / speed };
}

/** Où il est, vu de la caméra, par rapport à la Lune. */
export interface SantaPlace {
  /** Écart d'azimut (rad) : positif à gauche (sens de θ). */
  readonly yaw: number;
  /** Écart de hauteur (rad). */
  readonly pitch: number;
  /** Pente de sa trajectoire (rad) : il penche le nez quand il monte. */
  readonly slope: number;
}

/** Sa place `t` secondes après son départ. */
export function santaAt(route: SantaRoute, t: number): SantaPlace {
  const { rise, bob, waveLength } = SANTA;
  // Chemin parcouru au-delà de la Lune (rad) : négatif tant qu'il ne l'a pas atteinte.
  const along = route.speed * t - route.enter;
  const climb = rise / route.enter;
  const wave = (2 * Math.PI) / waveLength;
  return {
    yaw: -route.side * along,
    pitch: climb * along + bob * Math.sin(wave * along),
    slope: Math.atan(climb + bob * wave * Math.cos(wave * along)),
  };
}
