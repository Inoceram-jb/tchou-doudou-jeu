import type { SiteText } from './fr';

/** Textes de la page d'accueil, en anglais (addendum 1.0). */
export const SITE_EN: SiteText = {
  toDay: 'Switch to day',
  toNight: 'Switch to night',
  tagline: 'A little train to drive, for children aged 4 to 104.',
  heroAlt:
    'A little red wooden train bursts out of a sunny countryside, surrounded by a cow, sheep, balloons, numbers and letters.',
  nameLabel: 'Child’s first name (optional)',
  play: 'Play',
  nameTip:
    'With a name, the game says hello to your child, has them find its letters and names a station after them. You can change it in the parent menu.',
  advice:
    'On a computer, in Chrome or Edge. Plug in a controller (Xbox or compatible), or play with the keyboard.',
  game: {
    heading: 'The game',
    age: {
      title: 'Ages 4 and up',
      text: 'Drive your train through a world that makes itself up along the rails. On the way, there are colors, numbers and letters to find. Nothing to read, nothing to get wrong: every answer earns a cheer.',
    },
    pad: {
      title: 'With a controller or a finger',
      text: 'Four colored buttons are all it takes: A goes, B slows down, X blows the whistle, Y changes the view. The keyboard works too. On a tablet or phone, drive with a finger: one lever and big buttons.',
    },
    grownUp: {
      title: 'A grown-up can play along',
      text: 'On a computer, with a second controller, or the number pad and the mouse, they make hot-air balloons, herds and rainbows appear, and set little challenges.',
    },
    time: {
      title: 'Playtime has an end',
      text: 'A game lasts 15 minutes, or 10, or 20: the parent decides. When it ends, the train gently heads home to sleep in its shed.',
    },
  },
  controls: {
    heading: 'Controls',
    forChild: 'For the child',
    forGrownUp: 'For the grown-up',
    touch: 'Touch',
    pad: 'Controller',
    keyboard: 'Keyboard',
    rows: {
      accelerate: 'Go, go faster',
      brake: 'Slow down, stop, back up',
      whistle: 'Blow the whistle',
      camera: 'Change the view',
      junction: 'Choose a track at the junction',
      lights: 'Turn the headlights on and off',
      depot: 'Go to the train shed: change trains, see the album',
    },
    dpad: 'D-pad',
    leverUp: 'lever, push up:',
    leverDown: 'lever, pull down',
    leverReverse: 'all the way down: back up',
    screenArrows: 'on-screen arrows',
    whenStopped: 'when stopped',
    parentMenu: 'Parent menu: name, volume, playtime, copilot',
    parentGate: 'then a little sum to solve',
    corner: 'top left corner',
    seconds: 'seconds',
    copilot: 'Copilot',
    copilotNote: 'turn it on in the parent menu',
    computerOnly: 'on a computer only',
    secondPad: '2<sup>nd</sup> controller: D-pad, A, B, X, Y;',
    takesPhoto: 'takes a photo',
    numpad: 'number pad',
    to: 'to',
    mouse: 'and the mouse to touch the world',
    keys: { Space: 'Space', Enter: 'Enter', KeyW: 'W', KeyA: 'A' },
  },
  tips: {
    heading: 'On a tablet or phone',
    lead: 'Hold the device sideways and play with a finger; a controller works too. Three things to set up, once and for all:',
    colon: ':',
    share: 'Share',
    install: {
      title: 'Add it to the home screen',
      text: 'It then opens full screen, with no bar to tap by accident, and works offline. Progress is safer too: Safari erases it when a site goes 7 days without a visit.',
      ios: 'in Safari, {share} Share, then “Add to Home Screen”. The installed app keeps its own progress, so install it before you start.',
      android: 'in Chrome, the ⋮ menu, then “Install app” (or “Add to Home screen”).',
    },
    lock: {
      title: 'Keep your child in the game',
      text: 'A swipe from the edge of the screen goes back home or opens notifications. The game can’t prevent it, but the device can.',
      ios: 'Settings › Accessibility › Guided Access, turned on once. In the game, triple-click the side button (or the Home button), then “Start”. To leave: triple-click and your passcode.',
      android:
        'Settings › Security › App pinning (the path varies by phone). In the game, open your recent apps, tap the game’s icon, then “Pin”.',
    },
    sound: {
      title: 'Turn the sound up',
      text: 'Sound starts at the first tap. On iPhone, if you hear nothing, check that silent mode is off.',
    },
  },
  credits: {
    heading: 'Credits',
    models: '3D models, sound effects and animal sounds: made in code, for this game.',
    audio:
      'Music: generated with Lyria (Google, in Gemini). Voice: recorded in French by the author; otherwise, the browser’s speech synthesis.',
    tools: 'Smoke: Kenney (CC0). Font: Fredoka (SIL OFL). Three.js, Vite, Workbox (MIT).',
    privacy: 'No cookies, no tracking: progress is saved on this device only.',
  },
  support: {
    ask: 'Enjoying the game? Buy the&nbsp;author a&nbsp;coffee.',
    note: 'It stays free, with no ads; a donation unlocks nothing.',
    button: 'Support',
  },
  footer: 'Made by a dad for his 4-year-old son.',
  source: 'Source code on GitHub',
};
