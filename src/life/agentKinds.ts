import type { Habitat } from '../world/habitat';

/**
 * Espèces d'agents d'ambiance (GDD §6.1, §6.2, biomes §5.6) : données pures. Ajouter une
 * espèce = une entrée ici, un modèle (`models/animals`) et, si besoin, un cri.
 */
export const AGENT_KINDS = [
  'cow',
  'sheep',
  'chicken',
  'bird',
  'pedestrian',
  'child',
  'dog',
  'deer',
  'rabbit',
  'marmot',
  'goat',
  'farmer',
  'owl',
  // Désert (addendum 0.4) : toujours en fin de liste.
  'camel',
  'fennec',
  // Mer (addendum 0.4, jalon D).
  'boat',
  'gull',
  // Bonbons (addendum 0.4, jalon E).
  'gummyBear',
] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];

/** Réactions au sifflet (GDD §6.2). */
export type Reaction =
  | 'lookUp'
  | 'hop'
  | 'scatter'
  | 'flyAway'
  | 'wave'
  | 'jump'
  | 'runAlong'
  | 'bound'
  | 'whistleBack'
  | 'bleat'
  | 'hatTip'
  | 'flap'
  | 'toot'
  | 'swoop';

/**
 * La nuit : se coucher sur place, rentrer (invisible jusqu'au matin), ou rester là sans bouger
 * (le bateau, au mouillage).
 */
export type SleepStyle = 'lieDown' | 'hide' | 'stay';

/** Cris (`audio/animalSounds`) ; absent = réaction silencieuse. */
export type AnimalSound =
  | 'moo'
  | 'baa'
  | 'cluck'
  | 'tweet'
  | 'woof'
  | 'yay'
  | 'hello'
  | 'marmot'
  | 'bleat'
  | 'hoot'
  | 'grumble'
  | 'yip'
  | 'toot'
  | 'gull'
  | 'dolphin'
  | 'boing';

/** Où il vit : `BiomeDefinition.agents` (poids d'apparition, absent = jamais). */
export interface AgentInfo {
  /** Taille d'un groupe (troupeau, nuée…). */
  readonly group: readonly [number, number];
  /** Rayon de flânerie autour de chez lui (m). */
  readonly roam: number;
  /** Vitesse de marche (m/s). */
  readonly speed: number;
  readonly reaction: Reaction;
  readonly sleep: SleepStyle;
  /**
   * Couché la nuit (`sleep: 'lieDown'`, 0.7 D7) : la figurine bascule sur le flanc, ou sur le
   * dos (`onBack`), soulevée de `lift` m (repère du modèle : la demi-largeur du corps, ou son
   * dos) pour reposer sur le sol ; testé contre les modèles (`sleepLieDown.test.ts`).
   */
  readonly lie?: { readonly lift: number; readonly onBack?: boolean };
  /** Ne sort que la nuit (hibou). */
  readonly nocturnal?: boolean;
  /** Perché en hauteur sur le décor (arbre, champignon) au lieu d'être au sol. */
  readonly perched?: boolean;
  readonly sound?: AnimalSound;
  /** Où il vit (absent : sur la terre ferme, jamais sur l'eau ; addendum 0.4, jalon C). */
  readonly habitat?: Habitat;
  /**
   * Il plane en rond au-dessus de chez lui (la mouette, jalon D) : rayon `roam`, vitesse
   * `speed`, à cette hauteur au-dessus de la mer (m, avant l'échelle des agents).
   */
  readonly soar?: { readonly altitude: number };
}

export const AGENT_INFO: Readonly<Record<AgentKind, AgentInfo>> = {
  cow: {
    group: [2, 4],
    roam: 4,
    speed: 0.6,
    reaction: 'lookUp',
    sleep: 'lieDown',
    lie: { lift: 0.43 },
    sound: 'moo',
  },
  sheep: {
    group: [3, 5],
    roam: 4,
    speed: 0.7,
    reaction: 'hop',
    sleep: 'lieDown',
    lie: { lift: 0.41 },
    sound: 'baa',
  },
  chicken: {
    group: [3, 6],
    roam: 3,
    speed: 0.9,
    reaction: 'scatter',
    sleep: 'hide',
    sound: 'cluck',
  },
  bird: {
    group: [4, 7],
    roam: 3,
    speed: 0.8,
    reaction: 'flyAway',
    sleep: 'hide',
    sound: 'tweet',
  },
  pedestrian: {
    group: [1, 2],
    roam: 6,
    speed: 1.1,
    reaction: 'wave',
    sleep: 'hide',
    sound: 'hello',
  },
  child: {
    group: [1, 2],
    roam: 4,
    speed: 1.3,
    reaction: 'jump',
    sleep: 'hide',
    sound: 'yay',
  },
  dog: {
    group: [1, 1],
    roam: 5,
    speed: 1.6,
    reaction: 'runAlong',
    sleep: 'hide',
    sound: 'woof',
  },
  deer: {
    group: [1, 3],
    roam: 5,
    speed: 1,
    reaction: 'bound',
    sleep: 'lieDown',
    lie: { lift: 0.5 },
  },
  rabbit: {
    group: [1, 3],
    roam: 3,
    speed: 1.4,
    reaction: 'bound',
    sleep: 'hide',
  },
  marmot: {
    group: [1, 3],
    roam: 2,
    speed: 0.6,
    reaction: 'whistleBack',
    sleep: 'hide',
    sound: 'marmot',
  },
  goat: {
    group: [2, 4],
    roam: 4,
    speed: 0.7,
    reaction: 'bleat',
    sleep: 'lieDown',
    lie: { lift: 0.44 },
    sound: 'bleat',
  },
  farmer: {
    group: [1, 1],
    roam: 3,
    speed: 0.8,
    reaction: 'hatTip',
    sleep: 'hide',
  },
  owl: {
    group: [1, 1],
    roam: 0,
    speed: 0,
    reaction: 'flap',
    sleep: 'hide',
    nocturnal: true,
    perched: true,
    sound: 'hoot',
  },
  camel: {
    group: [2, 4],
    roam: 4,
    speed: 0.6,
    reaction: 'lookUp',
    sleep: 'lieDown',
    lie: { lift: 0.32 },
    sound: 'grumble',
  },
  fennec: {
    group: [1, 2],
    roam: 3,
    speed: 1.3,
    reaction: 'bound',
    sleep: 'hide',
    sound: 'yip',
  },
  // Petit bateau de pêche : il flâne lentement autour de son mouillage, fait « pouet ».
  boat: {
    group: [1, 1],
    roam: 2.5,
    speed: 0.4,
    reaction: 'toot',
    sleep: 'stay',
    sound: 'toot',
    habitat: 'water',
  },
  // Mouette : elle plane en rond, ailes tendues ; au sifflet, elle crie et pique vers l'eau.
  gull: {
    group: [3, 4],
    roam: 7,
    speed: 3.2,
    reaction: 'swoop',
    sleep: 'hide',
    sound: 'gull',
    habitat: 'air',
    soar: { altitude: 7 },
  },
  // Ourson en gomme : en petite bande ; au sifflet, il saute en l'air (« boing »).
  gummyBear: {
    group: [2, 4],
    roam: 3,
    speed: 0.7,
    reaction: 'jump',
    sleep: 'lieDown',
    lie: { lift: 0.3, onBack: true },
    sound: 'boing',
  },
};
