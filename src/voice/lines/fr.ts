import {
  familyLines,
  type ChallengeObject,
  type ColorKey,
  type CountAnimal,
  type CountN,
} from './families.ts';

/** Accord de chaque couleur en genre. */
const COLORS: Readonly<Record<ColorKey, { masc: string; fem: string }>> = {
  red: { masc: 'rouge', fem: 'rouge' },
  blue: { masc: 'bleu', fem: 'bleue' },
  yellow: { masc: 'jaune', fem: 'jaune' },
  green: { masc: 'vert', fem: 'verte' },
  orange: { masc: 'orange', fem: 'orange' },
  purple: { masc: 'violet', fem: 'violette' },
};
const OBJECTS: Readonly<Record<ChallengeObject, { name: string; fem: boolean }>> = {
  house: { name: 'la maison', fem: true },
  building: { name: "l'immeuble", fem: false },
  farm: { name: 'la ferme', fem: true },
  chalet: { name: 'le chalet', fem: false },
  cabin: { name: 'la cabane', fem: true },
};
const PLURALS: Readonly<Record<CountAnimal, string>> = {
  sheep: 'moutons',
  cow: 'vaches',
  chicken: 'poules',
  rabbit: 'lapins',
  deer: 'cerfs',
  camel: 'chameaux',
  gummyBear: 'oursons',
};
const NUMBERS: Readonly<Record<CountN, string>> = {
  2: 'Deux',
  3: 'Trois',
  4: 'Quatre',
  5: 'Cinq',
};

/** « la maison rouge », « l'immeuble vert » : le nom et sa couleur accordée. */
const colored = (o: ChallengeObject, c: ColorKey): string =>
  `${OBJECTS[o].name} ${OBJECTS[o].fem ? COLORS[c].fem : COLORS[c].masc}`;
const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Répliques en français (GDD §17.3), la référence des autres langues ; `{name}` est remplacé par
 * le prénom de l'enfant (jamais codé en dur). Voir aussi `docs/voice-script.md`.
 */
export const VOICE_FR = {
  ...familyLines({
    letter: (l) => `${l} !`,
    letterName: (l) => `${l} comme {name} !`,
    whereIs: (o, c) =>
      `Où est ${colored(o, c)} ? Siffle quand tu ${OBJECTS[o].fem ? 'la' : 'le'} vois !`,
    foundIt: (o, c) => `${OBJECTS[o].fem ? 'La' : 'Le'} voilà, ${colored(o, c)} !`,
    house: (o, c) => `${capitalized(colored(o, c))} !`,
    count: (a, n) => `${NUMBERS[n]} ${PLURALS[a]} !`,
  }),
  hello: 'Bonjour {name} !',
  letsgo: 'En route !',
  allAboard: 'En voiture !',
  stationName: 'La gare de {name} !',
  passengers_1: 'Un passager !',
  passengers_2: 'Deux passagers !',
  passengers_3: 'Trois passagers !',
  passengers_4: 'Quatre passagers !',
  passengers_5: 'Cinq passagers !',
  passengers_6: 'Six passagers !',
  milestone10: 'Dix ! Bravo !',
  albumComplete: 'Bravo {name} ! Toutes les lettres de ton prénom !',
  alphabetComplete: 'Bravo {name} ! Tout l’alphabet !',
  howMany: 'On compte ?',
  surprise: 'Surprise !',
  tired: 'Le petit train est fatigué… on rentre au dépôt !',
  goodnight: 'Bonne nuit le train ! À demain {name} !',
  /** La Lune touchée par le copilote fait un clin d'œil (addendum 0.2, V5b). */
  moonGoodnight: 'Bonne nuit !',
  /** Le Soleil touché par le copilote rit (V5b). */
  sunLaugh: 'Ha ha ha !',
  /**
   * Le Père Noël passe devant la Lune (addendum 0.8.1, B), puis répond au sifflet et au doigt :
   * de vrais mots (les autres personnages parlent en charabia).
   */
  santaMerryChristmas: 'Ho ! Ho ! Ho ! Joyeux Noël !',
  santaHoHoHo: 'Ho ! Ho ! Ho !',
  /**
   * Météo (addendum 0.3 §4) : les premières gouttes, les premiers flocons ; en Bonbons, les
   * premiers vermicelles (0.4).
   */
  rainStarts: 'Oh, il pleut !',
  snowStarts: 'Il neige !',
  sprinklesStarts: 'Des vermicelles !',
  /** Au premier saut du banc, en mer (addendum 0.4, jalon V) ; priorité basse, comme la météo. */
  dolphins: 'Des dauphins !',
  /** Après la pluie (addendum 0.3 §5) : l'arche apparaît devant le train. */
  rainbowAfterRain: 'Oh, un arc-en-ciel !',
  /** Un autocollant vient de se coller dans le coin (addendum 0.3 §6). */
  stickerNew: 'Un autocollant !',
  almostDone: 'Encore un petit tour !',
  callAdult: 'Appelle un adulte !',
  bravo: 'Bravo !',
  bravoName: 'Bravo {name} !',
  /** Sans prénom (addendum 0.6 Q5) : à la place des répliques avec lui, pour un autre prénom. */
  helloNoName: 'Bonjour !',
  albumCompleteNoName: 'Bravo ! Toutes les lettres de ton prénom !',
  alphabetCompleteNoName: 'Bravo ! Tout l’alphabet !',
  goodnightNoName: 'Bonne nuit le train ! À demain !',
  backForward: 'On repart en avant ?',
  track_red: 'La voie rouge !',
  track_blue: 'La voie bleue !',
  track_yellow: 'La voie jaune !',
  track_green: 'La voie verte !',
  track_orange: 'La voie orange !',
  track_purple: 'La voie violette !',
  color_red: 'Rouge !',
  color_blue: 'Bleu !',
  color_yellow: 'Jaune !',
  color_green: 'Vert !',
  color_orange: 'Orange !',
  color_purple: 'Violet !',
  wagons_1: 'Un wagon !',
  wagons_2: 'Deux wagons !',
  wagons_3: 'Trois wagons !',
  wagons_4: 'Quatre wagons !',
  wagons_5: 'Cinq wagons !',
  wagons_6: 'Six wagons !',
  wagons_7: 'Sept wagons !',
  wagons_8: 'Huit wagons !',
  trainFull: 'Huit wagons, le train est plein !',
  cowOnTrack: 'Oh ! Une vache ! Siffle !',
  n1: 'Un !',
  n2: 'Deux !',
  n3: 'Trois !',
  n4: 'Quatre !',
  n5: 'Cinq !',
  n6: 'Six !',
  n7: 'Sept !',
  n8: 'Huit !',
  n9: 'Neuf !',
  n10: 'Dix !',
};

export type LineKey = keyof typeof VOICE_FR;
/** Un catalogue de répliques : une langue doit avoir exactement les clés du français. */
export type VoiceLines = Readonly<Record<LineKey, string>>;
