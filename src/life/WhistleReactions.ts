import type { Reaction } from './agentKinds';

/** GDD §6.2 : le sifflet porte à 40 m. */
export const WHISTLE_REACH = 40;

/** Durée de chaque réaction (s), avant de revenir flâner. */
export const REACTION_SECONDS: Readonly<Record<Reaction, number>> = {
  lookUp: 1.6,
  hop: 1.2,
  scatter: 1.5,
  flyAway: 3,
  wave: 1.6,
  jump: 1.2,
  runAlong: 2.5,
  bound: 1.8,
  whistleBack: 1.2,
  bleat: 0.8,
  hatTip: 1.2,
  flap: 1,
  toot: 1.4,
  swoop: 1.8,
};

/** Après s'être envolés, les oiseaux reviennent se poser au bout de… (s). */
export const BIRD_AWAY_SECONDS = 10;
