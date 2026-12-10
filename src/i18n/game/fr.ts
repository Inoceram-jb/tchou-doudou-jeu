import { LOCALE_NAMES } from '../locale';

const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const;

const date = (d: Date): string => {
  const day = d.getDate();
  return `${day === 1 ? '1er' : day} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

/**
 * Textes d'écran du jeu, en français : le menu parent et ce que lit l'adulte (l'enfant ne lit
 * pas). Ce catalogue fait foi : les autres langues ont exactement les mêmes clés (`GameText`) ;
 * une phrase qui s'accorde ou se compose est une fonction (addendum 1.0 §3).
 */
export const GAME_FR = {
  hud: {
    sound: 'Activer le son',
    /** Rappel pour l'adulte, avant les deux boutons de la manette (« 3 s »). */
    hintKeyboard: 'Menu parent : Ctrl + P',
    or: 'ou',
    hintTouch: 'Menu parent : appuyer 3 s ici',
  },
  common: { close: 'Fermer', ok: 'Valider', back: 'Retour' },
  gate: {
    heading: 'Pour les grandes personnes',
    answer: 'Résultat',
    erase: 'Effacer',
    help: 'Au clavier : le résultat, puis Entrée. Au doigt : les chiffres, puis Valider. À la manette : croix ↑/↓ pour le chiffre, ←/→ pour la position, A pour valider, B pour fermer.',
    wrong: 'Ce n’est pas le bon résultat. Réessayez.',
    wait: (seconds: number) => `Trois erreurs : une nouvelle addition dans ${seconds} s.`,
  },
  menu: {
    heading: 'Menu parent',
    name: 'Prénom de l’enfant',
    nameHelp:
      'La voix, les gares et l’album de lettres utilisent ce prénom (au clavier, puis « Valider »).',
    volumes: 'Volumes',
    volume: { master: 'Général', music: 'Musique', sfx: 'Effets', voice: 'Voix' },
    percent: (value: string) => `${value} %`,
    /** Les deux mots : qui ne lit pas la langue du moment trouve la ligne quand même. */
    language: 'Langue (language)',
    languages: { auto: 'Automatique', ...LOCALE_NAMES },
    languageHelp: 'La langue change au dépôt, une fois ce menu fermé.',
    controls: 'Commandes',
    control: {
      auto: 'Automatiques (la dernière utilisée)',
      touch: 'Au doigt (écran tactile)',
      classic: 'Manette ou clavier',
    },
    controlsHelp:
      'Au doigt : levier et boutons à l’écran. La manette ou le clavier les cachent, un toucher les rend (automatiques).',
    bindings: 'Touches de l’enfant (manette, clavier)',
    bindingsButton: 'Touches…',
    photos: 'Photos-souvenirs (prises par le copilote)',
    photosButton: 'Photos…',
    album: 'Autocollants gagnés (l’album de l’enfant)',
    albumButton: 'Album…',
    timer: 'Minuteur de session',
    timerOff: 'Désactivé',
    minutes: (m: number) => `${m} minutes`,
    autoUnlock: 'Déverrouillage automatique',
    unlock: { never: 'Jamais', nextMorning: 'Le lendemain à 7 h' },
    sessionHelp:
      'La session commence au premier A et compte tout le temps, dépôt compris. Ensuite, le jeu reste verrouillé jusqu’à ce qu’une grande personne résolve l’addition (Ctrl + P ou View + Menu 3 s).',
    copilot: 'Copilote (2e joueur)',
    copilotDevice: {
      off: 'Désactivé (un joueur)',
      pad2: 'Manette 2',
      keyboard: 'Pavé numérique + souris',
    },
    copilotHelp:
      'Pavé numérique + souris : un clavier pour deux. L’enfant garde les flèches, Espace, C, H et Entrée ; le copilote a les touches 1 à 9 du pavé (9 : la photo), 0 et le point pour l’aiguillage, et le clic pour toucher le monde.',
    time: 'Heure du jour',
    timeMode: {
      cycle: 'Cycle normal (jour et nuit)',
      day: 'Toujours le jour',
      night: 'Toujours la nuit',
    },
    now: (phase: string) => `Maintenant : ${phase}`,
    phase: { day: 'le jour', dusk: 'le crépuscule', night: 'la nuit', dawn: 'l’aube' },
    toMorning: 'Passer au matin',
    toNight: 'Passer à la nuit',
    timeFixed: (mode: string) => `Avec « ${mode} », l’heure ne change pas.`,
    timeBusy: 'L’heure avance déjà, ou la session se termine.',
    timeAtDepot: 'Au dépôt, c’est immédiat : on le verra en repartant sur la voie.',
    timeOnTrack: 'Le ciel change en 10 secondes, une fois le menu fermé.',
    rainbow: 'Voie arc-en-ciel (surprise)',
    fps: 'Afficher les FPS',
    /** La sauvegarde, à l'abri ou non du ménage du navigateur (addendum 0.8 §1). */
    storage: {
      pending: 'Sauvegarde : protection demandée au navigateur…',
      persisted: 'Sauvegarde protégée : le navigateur ne l’effacera pas.',
      denied:
        'Sauvegarde non protégée : le navigateur peut l’effacer (Safari : après 7 jours sans jouer). Installez le jeu sur l’écran d’accueil pour la garder.',
      unsupported:
        'Sauvegarde non protégée : ce navigateur ne sait pas la garder à l’abri. Installez le jeu sur l’écran d’accueil pour la garder.',
    },
    reset: 'Réinitialiser la sauvegarde…',
    resetAsk: 'Tout effacer : prénom, album, surprises et réglages ?',
    resetNo: 'Non, garder',
    resetYes: 'Oui, tout effacer',
    help: 'Ctrl + P, View + Menu (3 s) ou, au doigt, le coin en haut à gauche (3 s) pour ouvrir et fermer ce menu. À la manette : croix ↑/↓ pour choisir, ←/→ pour régler, A pour valider, B pour fermer.',
  },
  bindings: {
    heading: 'Touches de l’enfant',
    help: '« Changer », puis la touche du clavier ou le bouton de la manette. S’il sert déjà, les deux actions échangent leurs touches.',
    columns: { action: 'Action', keyboard: 'Clavier', pad: 'Manette' },
    actions: {
      ACCELERATE: 'Avancer',
      BRAKE: 'Freiner, reculer',
      WHISTLE: 'Siffler',
      CAMERA: 'Changer de vue (au dépôt : partir)',
      JUNCTION_LEFT: 'Aiguillage à gauche',
      JUNCTION_RIGHT: 'Aiguillage à droite',
      DEPOT: 'Aller au dépôt',
      LIGHTS_ON: 'Phares : allumer (au dépôt : chapeau)',
      LIGHTS_OFF: 'Phares : éteindre (au dépôt : chapeau)',
      LIGHTS_TOGGLE: 'Phares : allumer ou éteindre',
    },
    change: 'Changer',
    press: 'Appuyez…',
    glyphs: 'Symboles de la manette (si elle est mal reconnue)',
    glyphsAuto: (family: string) => `Automatique (${family})`,
    neutral: 'neutre',
    neutralGlyphs: 'neutre : losange',
    defaults: 'Rétablir les touches par défaut',
    reserved:
      'Ne changent pas : Ctrl + P, View + Menu (3 s), Échap, les touches du copilote. Le pavé numérique est au copilote ; View et Guide sont réservés.',
    pad: (name: string) => `Manette : ${name}`,
    noPad: 'Aucune manette : appuyez sur un de ses boutons pour la voir ici.',
    listening: (action: string) =>
      `« ${action} » : appuyez sur la touche ou le bouton (Échap : annuler).`,
    padLights: 'À la manette, les phares ont deux boutons : un pour allumer, un pour éteindre.',
    padReserved: 'Ce bouton est réservé (View : menu parent ; Guide : Windows).',
    keyLights: 'Au clavier, les phares ont une seule touche (allumer ou éteindre).',
    keyReserved:
      'Cette touche ne peut pas servir (pavé numérique : copilote ; Échap, Tab, F1 à F12).',
    done: 'C’est noté.',
    swapped: (other: string, action: string) =>
      `C’est noté. « ${other} » prend l’ancienne touche de « ${action} ».`,
    restored: 'Touches et symboles par défaut rétablis.',
  },
  photos: {
    heading: 'Photos-souvenirs',
    help: 'Le copilote prend une photo avec la touche 9 du pavé numérique, le bouton Select de sa manette (View sur Xbox) ou la pastille 📷 de son coin d’écran.',
    empty: 'Aucune photo pour l’instant.',
    kept: (max: number) => `Le jeu garde les ${max} dernières photos : la plus ancienne part.`,
    notKept:
      'Ce navigateur ne peut pas les enregistrer : elles disparaîtront à la fermeture du jeu.',
    alt: (caption: string) => `Photo du ${caption}`,
    download: 'Télécharger',
    remove: 'Supprimer',
    confirm: 'Vraiment supprimer ?',
    /** Sur le cadre de la photo : « 12 novembre 2026 », « 1er janvier 2027 » (heure locale). */
    date,
    /** Légende de l'album : « 12 novembre 2026, 15 h 30 ». */
    caption: (d: Date) =>
      `${date(d)}, ${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`,
  },
  stickers: {
    heading: 'Album d’autocollants',
    count: (n: number, total: number) =>
      `${n} autocollant${n > 1 ? 's' : ''} sur ${total}. L’enfant ouvre son album au dépôt, avec le bouton Menu.`,
    pages: {
      friends: 'Animaux et amis',
      places: 'Lieux',
      sky: 'Événements et ciel',
      trips: 'Voyages',
    },
  },
};

export type GameText = typeof GAME_FR;
