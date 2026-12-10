import type { Action } from '../input/actions';
import { P1_KEYBOARD, type BindingSet } from '../input/bindings';
import { keyLabel } from '../input/keyLabels';
import type { PadFamily } from '../input/padProfiles';

/**
 * Symboles des boutons dans le HUD (addendum 0.2 §6, C1b et C3) : une table unique famille →
 * symbole, couleur et forme, par position. Le HUD suit la manette de J1, ou le clavier tant que
 * J1 n'en a pas. Positions en vocabulaire Xbox : A = bas, B = droite, X = gauche, Y = haut.
 */
export type GlyphFamily = PadFamily | 'keyboard';
export const GLYPH_FAMILIES: readonly GlyphFamily[] = [
  'xbox',
  'playstation',
  'nintendo',
  'generic',
  'keyboard',
];

export const FACE_POSITIONS = ['A', 'B', 'X', 'Y'] as const;
export type FacePosition = (typeof FACE_POSITIONS)[number];

export interface ButtonGlyph {
  /** Le symbole en un caractère (tests, `data-symbol`). */
  readonly symbol: string;
  /** Ce qui est dessiné dans la pastille : une lettre, ou un dessin SVG. */
  readonly html: string;
  /** Fond de la pastille. */
  readonly color: string;
  /** Icône de l'action sur fond blanc, à côté de la pastille (contraste). */
  readonly ink: string;
  /** Touche large (la barre d'espace). */
  readonly wide?: boolean;
}

export interface GlyphSet {
  readonly face: Readonly<Record<FacePosition, ButtonGlyph>>;
  /** La croix ↑ ↓ du chapeau, au dépôt (sa couleur n'est pas utilisée). */
  readonly hat: ButtonGlyph;
}

/** Couleurs du HUD (celles des boutons Xbox, GDD §9). */
const GREEN = '#46a758';
const RED = '#e5484d';
const BLUE = '#3e8ede';
const YELLOW = '#ffc53d';
/** Jaune foncé : l'icône jaune sur fond blanc se lirait mal. */
const YELLOW_INK = '#d99a00';
const PINK = '#d6409f';
const TEAL = '#12a594';
const SLATE = '#7c7a87';
const SLATE_INK = '#55505f';
const KEYCAP = '#fffaf0';

const svg = (body: string) => `<svg viewBox="0 0 24 24">${body}</svg>`;
const stroke = 'fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"';

const letter = (symbol: string, color: string, ink = color): ButtonGlyph => ({
  symbol,
  html: symbol,
  color,
  ink,
});

const XBOX: GlyphSet['face'] = {
  A: letter('A', GREEN),
  B: letter('B', RED),
  X: letter('X', BLUE),
  Y: letter('Y', YELLOW, YELLOW_INK),
};

const PLAYSTATION: GlyphSet['face'] = {
  A: {
    symbol: '✕',
    html: svg(`<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" ${stroke}/>`),
    color: BLUE,
    ink: BLUE,
  },
  B: {
    symbol: '○',
    html: svg(`<circle cx="12" cy="12" r="6.6" ${stroke}/>`),
    color: RED,
    ink: RED,
  },
  X: {
    symbol: '□',
    html: svg(`<rect x="6" y="6" width="12" height="12" rx="1" ${stroke}/>`),
    color: PINK,
    ink: PINK,
  },
  Y: {
    symbol: '△',
    html: svg(`<path d="M12 5.2l7.2 12.6H4.8z" ${stroke} stroke-linejoin="round"/>`),
    color: TEAL,
    ink: TEAL,
  },
};

/** Super Nintendo : A rouge, B jaune, X bleu, Y vert, en position Nintendo. */
const NINTENDO: GlyphSet['face'] = {
  A: letter('B', YELLOW, YELLOW_INK),
  B: letter('A', RED),
  X: letter('Y', GREEN),
  Y: letter('X', BLUE),
};

/** Losange de position : quatre points, plein là où est le bouton. */
const DIAMOND: Readonly<Record<FacePosition, readonly [number, number]>> = {
  A: [12, 19],
  B: [19, 12],
  X: [5, 12],
  Y: [12, 5],
};
function diamond(position: FacePosition): ButtonGlyph {
  const dots = FACE_POSITIONS.map((p) => {
    const [cx, cy] = DIAMOND[p];
    return p === position
      ? `<circle cx="${cx}" cy="${cy}" r="4" fill="currentColor" data-on/>`
      : `<circle cx="${cx}" cy="${cy}" r="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/>`;
  });
  return { symbol: '◆', html: svg(dots.join('')), color: SLATE, ink: SLATE_INK };
}
const GENERIC: GlyphSet['face'] = {
  A: diamond('A'),
  B: diamond('B'),
  X: diamond('X'),
  Y: diamond('Y'),
};

const arrow = (rotate: number) =>
  svg(
    `<path d="M12 4l7 8h-4.4v8H9.4v-8H5z" fill="currentColor" transform="rotate(${rotate} 12 12)"/>`,
  );

/** Une touche du clavier dessinée (`KeyboardEvent.code`), sans mot. */
export function keyGlyph(code: string): Omit<ButtonGlyph, 'color' | 'ink'> {
  switch (code) {
    case 'ArrowUp':
      return { symbol: '↑', html: arrow(0) };
    case 'ArrowRight':
      return { symbol: '→', html: arrow(90) };
    case 'ArrowDown':
      return { symbol: '↓', html: arrow(180) };
    case 'ArrowLeft':
      return { symbol: '←', html: arrow(270) };
    case 'Space':
      return { symbol: '⎵', html: svg(`<path d="M4 10v5h16v-5" ${stroke}/>`), wide: true };
    case 'Enter':
    case 'NumpadEnter':
      return { symbol: '⏎', html: svg(`<path d="M19 5v7H6m4-4l-4 4 4 4" ${stroke}/>`) };
    case 'Backspace':
      return {
        symbol: '⌫',
        html: svg(
          `<path d="M9 6h11v12H9l-6-6zM12 9.5l5 5m0-5l-5 5" ${stroke} stroke-width="2.4" stroke-linejoin="round"/>`,
        ),
      };
    default: {
      // Ce qui est écrit sur la touche (AZERTY : KeyQ porte un A), sinon la lettre du code.
      const symbol = keyLabel(code) ?? code.replace(/^(Key|Digit|Numpad)/, '');
      return { symbol, html: symbol.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`) };
    }
  }
}

/** Croix de la manette, flèches ↑ et ↓ en blanc. */
const DPAD_UP_DOWN: ButtonGlyph = {
  symbol: '✚',
  html: '<svg viewBox="0 0 24 24"><path fill="#55505f" d="M9 2h6a1 1 0 0 1 1 1v5h5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-5v5a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-5H3a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1h5V3a1 1 0 0 1 1-1z"/><path fill="#fff" d="M12 3.4l2.8 3.8H9.2zM12 20.6l-2.8-3.8h5.6z"/></svg>',
  color: SLATE,
  ink: SLATE_INK,
};

type PadGlyphFamily = Exclude<GlyphFamily, 'keyboard'>;
const PAD_FACES: Readonly<Record<PadGlyphFamily, GlyphSet['face']>> = {
  xbox: XBOX,
  playstation: PLAYSTATION,
  nintendo: NINTENDO,
  generic: GENERIC,
};

/** Une pastille grise : croix, stick, gâchettes, Menu, bouton brut. */
const grey = (symbol: string, html = symbol): ButtonGlyph => ({
  symbol,
  html,
  color: SLATE,
  ink: SLATE_INK,
});
const ARROWS: Readonly<Record<string, readonly [string, number]>> = {
  DPAD_UP: ['↑', 0],
  DPAD_RIGHT: ['→', 90],
  DPAD_DOWN: ['↓', 180],
  DPAD_LEFT: ['←', 270],
};
const stick = (rotate: number) =>
  svg(
    `<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 6.5l4.5 5.5h-2.8v5.5h-3.4V12H7.5z" fill="currentColor" transform="rotate(${rotate} 12 12)"/>`,
  );
/** Épaules, gâchettes, clics des sticks et Menu, comme ils sont écrits sur chaque manette. */
const OTHER_LABELS: Readonly<Record<PadGlyphFamily, Readonly<Record<string, string>>>> = {
  xbox: { LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', LS: 'LS', RS: 'RS', MENU: '☰' },
  playstation: { LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', LS: 'L3', RS: 'R3', MENU: '▶' },
  nintendo: { LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', LS: 'LS', RS: 'RS', MENU: '+' },
  generic: { LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', LS: 'L3', RS: 'R3', MENU: '☰' },
};
const isFace = (control: string): control is FacePosition =>
  (FACE_POSITIONS as readonly string[]).includes(control);

/** Le bouton View (Select) : deux pastilles, la pleine et la creuse (même dessin partout). */
export const VIEW_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="8.5" width="9" height="7" rx="3.5" fill="currentColor"/><rect x="14.4" y="9.4" width="8.2" height="5.2" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';

/** Symbole de n'importe quel contrôle de J1 (`PadReader`, ou `event.code` au clavier). */
export function controlGlyph(family: GlyphFamily, control: string, ink = SLATE_INK): ButtonGlyph {
  if (family === 'keyboard') return { ...keyGlyph(control), color: KEYCAP, ink };
  if (isFace(control)) return PAD_FACES[family][control];
  if (control === 'VIEW') return grey('⧉', VIEW_SVG);
  const arrowOf = ARROWS[control];
  if (arrowOf) return grey(arrowOf[0], arrow(arrowOf[1]));
  if (control === 'STICK_LEFT') return grey('⇠', stick(270));
  if (control === 'STICK_RIGHT') return grey('⇢', stick(90));
  const label = OTHER_LABELS[family][control] ?? /^BTN(\d+)$/.exec(control)?.[1] ?? '?';
  return grey(label);
}

/** Pastilles du HUD, par position : l'action qu'elles montrent (`Hud`, icônes). */
const SLOT_ACTION: Readonly<Record<FacePosition, Action>> = {
  A: 'ACCELERATE',
  B: 'BRAKE',
  X: 'WHISTLE',
  Y: 'CAMERA',
};
/** Au clavier, l'icône garde la couleur du bouton de la manette. */
const SLOT_INK: Readonly<Record<FacePosition, string>> = {
  A: GREEN,
  B: RED,
  X: BLUE,
  Y: YELLOW_INK,
};

/**
 * Symboles du HUD pour J1 : chaque pastille montre le contrôle de son action dans `set` (les
 * touches choisies par le parent comprises, addendum 0.2 §7) ; le chapeau, la croix ↑ ↓ des
 * phares (ou leur contrôle), et au clavier leur touche (H).
 */
const controlOf = (set: BindingSet, action: Action): string =>
  set.bindings.find((b) => b.action === action)?.control ?? '';

/** Touche de l'album au dépôt : celle de l'action `DEPOT` (Menu, Entrée, ou le choix du parent). */
export const menuGlyph = (family: GlyphFamily, set: BindingSet): ButtonGlyph =>
  controlGlyph(family, controlOf(set, 'DEPOT'));

export function hudGlyphs(family: GlyphFamily, set: BindingSet): GlyphSet {
  const control = (action: Action) => controlOf(set, action);
  const face = {} as Record<FacePosition, ButtonGlyph>;
  for (const p of FACE_POSITIONS)
    face[p] = controlGlyph(family, control(SLOT_ACTION[p]), SLOT_INK[p]);
  if (family === 'keyboard') return { face, hat: controlGlyph(family, control('LIGHTS_TOGGLE')) };
  const dpad = control('LIGHTS_ON') === 'DPAD_UP' && control('LIGHTS_OFF') === 'DPAD_DOWN';
  return { face, hat: dpad ? DPAD_UP_DOWN : controlGlyph(family, control('LIGHTS_ON')) };
}

/**
 * Place de chaque pastille (son action) dans le losange : la manette ne change pas quand le
 * parent change les touches, c'est l'icône qui va sur le bouton de son action (retour de test,
 * C2). Action hors des quatre boutons (RB…) : sa place, ou la première restée libre. Le clavier
 * n'a pas de losange : chaque action garde sa place.
 */
export function hudPlaces(
  family: GlyphFamily,
  set: BindingSet,
): Record<FacePosition, FacePosition> {
  const places = { A: 'A', B: 'B', X: 'X', Y: 'Y' } as Record<FacePosition, FacePosition>;
  if (family === 'keyboard') return places;
  const control = (slot: FacePosition) =>
    set.bindings.find((b) => b.action === SLOT_ACTION[slot])?.control ?? '';
  const taken = new Set<FacePosition>();
  const loose: FacePosition[] = [];
  for (const slot of FACE_POSITIONS) {
    const c = control(slot);
    if (isFace(c)) {
      places[slot] = c;
      taken.add(c);
    } else loose.push(slot);
  }
  for (const slot of loose) {
    const place = taken.has(slot) ? FACE_POSITIONS.find((p) => !taken.has(p)) : slot;
    places[slot] = place ?? slot;
    taken.add(places[slot]);
  }
  return places;
}

const SETS: Readonly<Record<GlyphFamily, GlyphSet>> = {
  xbox: { face: XBOX, hat: DPAD_UP_DOWN },
  playstation: { face: PLAYSTATION, hat: DPAD_UP_DOWN },
  nintendo: { face: NINTENDO, hat: DPAD_UP_DOWN },
  generic: { face: GENERIC, hat: DPAD_UP_DOWN },
  keyboard: hudGlyphs('keyboard', P1_KEYBOARD),
};

/** Symboles par position, sans choix du parent (copilote, et valeurs par défaut). */
export const glyphSet = (family: GlyphFamily): GlyphSet => SETS[family];

/** Dessine un symbole dans son élément (`data-symbol` : ce que lisent les tests e2e). */
export function drawGlyph(el: HTMLElement, glyph: ButtonGlyph): void {
  el.innerHTML = glyph.html;
  el.dataset.symbol = glyph.symbol;
  el.classList.toggle('wide', glyph.wide === true);
}
