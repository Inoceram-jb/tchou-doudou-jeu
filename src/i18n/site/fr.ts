/**
 * Textes de la page d'accueil, en français (validés le 26 novembre 2026). Ce catalogue fait foi :
 * les autres langues ont exactement les mêmes clés (`SiteText`). Séparé du jeu : la page reste
 * légère (addendum 1.0 §3).
 */
export const SITE_FR = {
  toDay: 'Passer au jour',
  toNight: 'Passer à la nuit',
  tagline: 'Un petit train à conduire, pour les enfants de 4 à 104 ans.',
  heroAlt:
    'Un petit train en bois rouge jaillit d’une campagne ensoleillée, entouré d’une vache, de moutons, de ballons, de chiffres et de lettres.',
  nameLabel: 'Prénom de l’enfant (facultatif)',
  play: 'Jouer',
  nameTip:
    'Avec son prénom, le jeu salue l’enfant, lui fait trouver ses lettres et donne son nom à une gare. Vous pourrez le changer dans le menu parent.',
  advice:
    'Sur ordinateur, dans Chrome ou Edge. Branchez une manette (Xbox ou compatible), ou jouez au clavier.',
  game: {
    heading: 'Le jeu',
    age: {
      title: 'À partir de 4 ans',
      text: 'On conduit son train dans un monde qui s’invente au fil des rails. En chemin, des couleurs, des chiffres et des lettres à trouver. Rien à lire, rien à rater : chaque réponse vaut un bravo.',
    },
    pad: {
      title: 'À la manette ou au doigt',
      text: 'Quatre boutons de couleur suffisent : A avance, B ralentit, X siffle, Y change de vue. Le clavier marche aussi. Sur tablette ou téléphone, on conduit au doigt : un levier et de gros boutons.',
    },
    grownUp: {
      title: 'Une grande personne joue avec, si elle veut',
      text: 'Sur ordinateur, avec une 2<sup>e</sup> manette, ou le pavé numérique et la souris, elle fait apparaître montgolfières, troupeaux et arcs-en-ciel, et lance de petits défis.',
    },
    time: {
      title: 'Le temps est compté',
      text: 'Une partie dure 15 minutes, ou 10, ou 20, au choix du parent. À la fin, le train rentre dormir au dépôt, tout doucement.',
    },
  },
  controls: {
    heading: 'Les commandes',
    forChild: 'Pour l’enfant',
    forGrownUp: 'Pour la grande personne',
    touch: 'Au doigt',
    pad: 'Manette',
    keyboard: 'Clavier',
    rows: {
      accelerate: 'Avancer, aller plus vite',
      brake: 'Ralentir, s’arrêter, reculer',
      whistle: 'Siffler',
      camera: 'Changer de vue',
      junction: 'Choisir sa voie à l’aiguillage',
      lights: 'Allumer, éteindre les phares',
      depot: 'Aller au dépôt : changer de train, voir l’album',
    },
    dpad: 'croix',
    leverUp: 'levier, vers le haut :',
    leverDown: 'levier, vers le bas',
    leverReverse: 'tout en bas : reculer',
    screenArrows: 'flèches à l’écran',
    whenStopped: 'à l’arrêt',
    parentMenu: 'Menu parent : prénom, volume, durée, copilote',
    parentGate: 'puis une petite addition à résoudre',
    corner: 'coin en haut à gauche',
    seconds: 'secondes',
    copilot: 'Copilote',
    copilotNote: 'à activer dans le menu parent',
    computerOnly: 'sur ordinateur seulement',
    secondPad: '2<sup>e</sup> manette : croix, A, B, X, Y ;',
    takesPhoto: 'prend une photo',
    numpad: 'pavé numérique',
    to: 'à',
    mouse: 'et la souris pour toucher le monde',
    /** KeyW et KeyA sont des positions : Z et Q sur un clavier français (addendum 1.0.2). */
    keys: { Space: 'Espace', Enter: 'Entrée', KeyW: 'Z', KeyA: 'Q' },
  },
  tips: {
    heading: 'Sur tablette ou téléphone',
    lead: 'Le jeu se tient à l’horizontale et se joue au doigt ; une manette marche aussi. Trois réglages, une fois pour toutes :',
    /** Deux-points, avec l'espace que la langue met devant. */
    colon: ' :',
    share: 'Partager',
    install: {
      title: 'Installez-le sur l’écran d’accueil',
      text: 'Il s’ouvre alors en plein écran, sans barre à toucher par mégarde, et marche sans Internet. Sa partie est aussi mieux gardée : Safari efface celle d’un site resté 7 jours sans visite.',
      /** `{share}` : le dessin du bouton Partager. */
      ios: 'dans Safari, {share} Partager, puis « Sur l’écran d’accueil ». L’application installée a sa propre partie : installez-la dès le début.',
      android:
        'dans Chrome, le menu ⋮, puis « Installer l’application » (ou « Ajouter à l’écran d’accueil »).',
    },
    lock: {
      title: 'Gardez l’enfant dans le jeu',
      text: 'Un glissé depuis le bord de l’écran ramène à l’accueil ou ouvre les notifications. Le jeu ne peut pas l’empêcher, l’appareil si.',
      ios: 'Réglages › Accessibilité › Accès guidé, à activer une fois. Dans le jeu, triple-cliquez sur le bouton latéral (ou le bouton principal), puis « Démarrer ». Pour sortir : triple-clic et votre code.',
      android:
        'Paramètres › Sécurité › Épinglage d’application (le chemin varie selon le téléphone). Dans le jeu, ouvrez les applications récentes, touchez l’icône du jeu, puis « Épingler ».',
    },
    sound: {
      title: 'Montez le son',
      text: 'Le son démarre au premier toucher. Sur iPhone, si l’on n’entend rien, vérifiez que le mode silencieux est coupé.',
    },
  },
  credits: {
    heading: 'Crédits',
    models: 'Modèles 3D, bruitages et cris d’animaux : faits en code, pour ce jeu.',
    audio:
      'Musiques : générées avec Lyria (Google, dans Gemini). Voix : enregistrées par l’auteur ; sinon, la synthèse vocale du navigateur.',
    tools: 'Fumée : Kenney (CC0). Police : Fredoka (SIL OFL). Three.js, Vite, Workbox (MIT).',
    privacy:
      'Aucun cookie, aucune mesure d’audience : la partie est enregistrée sur cet appareil seulement.',
  },
  support: {
    ask: 'Le jeu vous plaît&nbsp;? Offrez un café à&nbsp;l’auteur.',
    note: 'Il reste gratuit et sans publicité&nbsp;; un don ne débloque rien.',
    button: 'Soutenir',
  },
  footer: 'Conçu par un papa pour son fils de 4 ans.',
  source: 'Code source sur GitHub',
};

export type SiteText = typeof SITE_FR;
