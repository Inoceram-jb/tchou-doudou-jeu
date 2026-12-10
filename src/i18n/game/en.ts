import { LOCALE_NAMES } from '../locale';
import type { GameText } from './fr';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const date = (d: Date): string => `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;

/** « 3:30 pm ». */
const time = (d: Date): string => {
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

/** Textes d'écran du jeu, en anglais (addendum 1.0). */
export const GAME_EN: GameText = {
  hud: {
    sound: 'Turn the sound on',
    hintKeyboard: 'Parent menu: Ctrl + P',
    or: 'or',
    hintTouch: 'Parent menu: hold here for 3 s',
  },
  common: { close: 'Close', ok: 'OK', back: 'Back' },
  gate: {
    heading: 'For grown-ups',
    answer: 'Answer',
    erase: 'Erase',
    help: 'Keyboard: type the answer, then Enter. Touch: tap the digits, then OK. Controller: D-pad ↑/↓ for the digit, ←/→ for the position, A to confirm, B to close.',
    wrong: 'That’s not the right answer. Try again.',
    wait: (seconds) => `Three wrong answers: a new sum in ${seconds} s.`,
  },
  menu: {
    heading: 'Parent menu',
    name: 'Child’s first name',
    nameHelp: 'Used by the voice, the stations and the letter album (type it, then “OK”).',
    volumes: 'Volume',
    volume: { master: 'Overall', music: 'Music', sfx: 'Effects', voice: 'Voice' },
    percent: (value) => `${value}%`,
    language: 'Language (langue)',
    languages: { auto: 'Automatic', ...LOCALE_NAMES },
    languageHelp: 'The language changes at the depot, once this menu is closed.',
    controls: 'Controls',
    control: {
      auto: 'Automatic (last used)',
      touch: 'Touch (touchscreen)',
      classic: 'Controller or keyboard',
    },
    controlsHelp:
      'Touch: lever and buttons on screen. Using the controller or keyboard hides them, a tap brings them back (automatic).',
    bindings: 'Child’s buttons and keys',
    bindingsButton: 'Buttons…',
    photos: 'Souvenir photos (taken by the co-pilot)',
    photosButton: 'Photos…',
    album: 'Stickers collected (the child’s album)',
    albumButton: 'Album…',
    timer: 'Session timer',
    timerOff: 'Off',
    minutes: (m) => `${m} minutes`,
    autoUnlock: 'Automatic unlock',
    unlock: { never: 'Never', nextMorning: 'The next day at 7 am' },
    sessionHelp:
      'The session starts at the first press of A and all time counts, even at the depot. After that, the game stays locked until a grown-up solves the sum (Ctrl + P, or View + Menu for 3 s).',
    copilot: 'Co-pilot (2nd player)',
    copilotDevice: {
      off: 'Off (one player)',
      pad2: 'Controller 2',
      keyboard: 'Numeric keypad + mouse',
    },
    copilotHelp:
      'Numeric keypad + mouse: one keyboard for two. The child keeps the arrows, Space, C, H and Enter; the co-pilot has keypad keys 1 to 9 (9 takes a photo), 0 and the decimal point to choose the track, and clicks to touch the world.',
    time: 'Time of day',
    timeMode: {
      cycle: 'Normal (day and night)',
      day: 'Always day',
      night: 'Always night',
    },
    now: (phase) => `Right now: ${phase}`,
    phase: { day: 'day', dusk: 'dusk', night: 'night', dawn: 'dawn' },
    toMorning: 'Skip to morning',
    toNight: 'Skip to night',
    timeFixed: (mode) => `With “${mode}”, the time does not change.`,
    timeBusy: 'Time is already moving on, or the session is ending.',
    timeAtDepot: 'At the depot, it is instant: you will see it back on the track.',
    timeOnTrack: 'The sky changes over 10 seconds, once the menu is closed.',
    rainbow: 'Rainbow track (surprise)',
    fps: 'Show FPS',
    storage: {
      pending: 'Saved game: asking the browser to protect it…',
      persisted: 'Saved game protected: the browser will not delete it.',
      denied:
        'Saved game not protected: the browser may delete it (Safari: after 7 days without playing). Add the game to the home screen to keep it.',
      unsupported:
        'Saved game not protected: this browser cannot keep it safe. Add the game to the home screen to keep it.',
    },
    reset: 'Reset the saved game…',
    resetAsk: 'Erase everything: name, album, surprises and settings?',
    resetNo: 'No, keep it',
    resetYes: 'Yes, erase everything',
    help: 'Ctrl + P, View + Menu (3 s) or, by touch, the top left corner (3 s) to open and close this menu. Controller: D-pad ↑/↓ to choose, ←/→ to adjust, A to confirm, B to close.',
  },
  bindings: {
    heading: 'Child’s buttons and keys',
    help: 'Press “Change”, then the key or controller button. If it is already in use, the two actions swap.',
    columns: { action: 'Action', keyboard: 'Keyboard', pad: 'Controller' },
    actions: {
      ACCELERATE: 'Go',
      BRAKE: 'Brake, reverse',
      WHISTLE: 'Whistle',
      CAMERA: 'Change view (at the depot: leave)',
      JUNCTION_LEFT: 'Take the left track',
      JUNCTION_RIGHT: 'Take the right track',
      DEPOT: 'Go to the depot',
      LIGHTS_ON: 'Headlights on (at the depot: hat)',
      LIGHTS_OFF: 'Headlights off (at the depot: hat)',
      LIGHTS_TOGGLE: 'Headlights on or off',
    },
    change: 'Change',
    press: 'Press…',
    glyphs: 'Controller symbols (if it is not recognised)',
    glyphsAuto: (family) => `Automatic (${family})`,
    neutral: 'neutral',
    neutralGlyphs: 'neutral: diamond',
    defaults: 'Restore the defaults',
    reserved:
      'These never change: Ctrl + P, View + Menu (3 s), Esc, the co-pilot’s keys. The numeric keypad belongs to the co-pilot; View and Guide are reserved.',
    pad: (name) => `Controller: ${name}`,
    noPad: 'No controller: press one of its buttons to see it here.',
    listening: (action) => `“${action}”: press the key or button (Esc to cancel).`,
    padLights: 'On a controller, the headlights use two buttons: one for on, one for off.',
    padReserved: 'This button is reserved (View: parent menu; Guide: Windows).',
    keyLights: 'On the keyboard, the headlights use a single key (on or off).',
    keyReserved: 'This key cannot be used (numeric keypad: co-pilot; Esc, Tab, F1 to F12).',
    done: 'Done.',
    swapped: (other, action) => `Done. “${other}” takes the old key of “${action}”.`,
    restored: 'Default buttons, keys and symbols restored.',
  },
  photos: {
    heading: 'Souvenir photos',
    help: 'The co-pilot takes a photo with key 9 on the numeric keypad, the Select button on their controller (View on Xbox) or the 📷 badge in their corner of the screen.',
    empty: 'No photos yet.',
    kept: (max) => `The game keeps the last ${max} photos: the oldest one goes.`,
    notKept: 'This browser cannot save them: they will disappear when the game is closed.',
    alt: (caption) => `Photo taken ${caption}`,
    download: 'Download',
    remove: 'Delete',
    confirm: 'Really delete?',
    date,
    caption: (d) => `${date(d)}, ${time(d)}`,
  },
  stickers: {
    heading: 'Sticker album',
    count: (n, total) =>
      `${n} of ${total} stickers. The child opens the album at the depot, with the Menu button.`,
    pages: {
      friends: 'Animals and friends',
      places: 'Places',
      sky: 'Events and sky',
      trips: 'Journeys',
    },
  },
};
