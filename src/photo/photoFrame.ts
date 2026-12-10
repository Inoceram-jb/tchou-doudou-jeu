import { PALETTE } from '../models/palette';

/**
 * Cadre de la photo-souvenir (addendum 0.2 §8) : un cadre en bois dessiné en code, comme les
 * jouets du jeu, avec la date en petit sur la planche du bas. Logique pure : la mise en page ;
 * le dessin est dans `PhotoCapture`.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export type FrameSide = 'top' | 'right' | 'bottom' | 'left';

/** Une planche : un trapèze (coins en onglet), sa teinte selon la lumière d'en haut. */
export interface FramePlank {
  readonly side: FrameSide;
  readonly points: readonly Point[];
  readonly color: string;
}

export interface GrainLine {
  readonly from: Point;
  readonly to: Point;
}

export interface Peg extends Point {
  readonly r: number;
}

export interface PhotoFrameLayout {
  /** Taille de l'image finale (cadre compris). */
  readonly width: number;
  readonly height: number;
  /** Épaisseur du cadre. */
  readonly border: number;
  /** Où va l'image du jeu. */
  readonly photo: Rect;
  readonly planks: readonly FramePlank[];
  readonly grain: readonly GrainLine[];
  readonly pegs: readonly Peg[];
  /** Date calée à droite (`x` = bord droit du texte), centrée en hauteur sur `y`. */
  readonly date: {
    readonly text: string;
    readonly x: number;
    readonly y: number;
    readonly size: number;
  };
}

/** Plus grand côté de la photo (px) : au-delà, l'image est réduite. */
export const PHOTO_MAX_SIDE = 1600;
const BORDER_RATIO = 0.08;
const MIN_BORDER = 24;

export const FRAME_COLORS = {
  top: PALETTE.woodLight,
  side: '#DDB988',
  bottom: '#D2AB78',
  grain: 'rgb(139 90 43 / 0.25)',
  peg: '#A8743F',
  pegShine: 'rgb(255 255 255 / 0.35)',
  /** Liseré sombre entre le bois et la photo (la photo est « posée » dans le cadre). */
  edge: 'rgb(60 36 14 / 0.45)',
  ink: PALETTE.woodDark,
} as const;

/** Profondeur des fils du bois (part de l'épaisseur) et retraits à chaque bout. */
const GRAIN: readonly { depth: number; start: number; end: number }[] = [
  { depth: 0.28, start: 0.45, end: 0.75 },
  { depth: 0.52, start: 0.9, end: 0.5 },
  { depth: 0.76, start: 0.6, end: 1.0 },
];

const two = (n: number): string => String(n).padStart(2, '0');

/** Nom du fichier téléchargé : `tchou-doudou-2026-11-12-153007.jpg`. */
export function photoFileName(d: Date): string {
  const day = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  return `tchou-doudou-${day}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.jpg`;
}

/** Mise en page du cadre autour d'une image `sourceW` × `sourceH`, la date écrite dessus. */
export function photoFrame(sourceW: number, sourceH: number, date: string): PhotoFrameLayout {
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(sourceW, sourceH));
  const w = Math.round(sourceW * scale);
  const h = Math.round(sourceH * scale);
  const b = Math.max(MIN_BORDER, Math.round(BORDER_RATIO * Math.min(w, h)));
  const W = w + 2 * b;
  const H = h + 2 * b;
  const p = (x: number, y: number): Point => ({ x, y });
  return {
    width: W,
    height: H,
    border: b,
    photo: { x: b, y: b, w, h },
    planks: [
      { side: 'top', color: FRAME_COLORS.top, points: [p(0, 0), p(W, 0), p(W - b, b), p(b, b)] },
      {
        side: 'right',
        color: FRAME_COLORS.side,
        points: [p(W, 0), p(W, H), p(W - b, H - b), p(W - b, b)],
      },
      {
        side: 'bottom',
        color: FRAME_COLORS.bottom,
        points: [p(0, H), p(b, H - b), p(W - b, H - b), p(W, H)],
      },
      { side: 'left', color: FRAME_COLORS.side, points: [p(0, 0), p(b, b), p(b, H - b), p(0, H)] },
    ],
    grain: grainLines(W, H, b),
    pegs: [p(b / 2, b / 2), p(W - b / 2, b / 2), p(W - b / 2, H - b / 2), p(b / 2, H - b / 2)].map(
      (c) => ({ ...c, r: Math.round(b * 0.16) }),
    ),
    date: { text: date, x: W - b, y: H - b / 2, size: Math.round(b * 0.4) },
  };
}

/**
 * Fils du bois : parallèles à chaque planche, à trois profondeurs, raccourcis aux deux bouts
 * pour ne pas toucher les onglets (à la profondeur `d`, la planche commence à `d` du coin).
 */
function grainLines(W: number, H: number, b: number): GrainLine[] {
  const lines: GrainLine[] = [];
  for (const g of GRAIN) {
    const d = g.depth * b;
    const s = d + g.start * b;
    const e = d + g.end * b;
    lines.push(
      { from: { x: s, y: d }, to: { x: W - e, y: d } },
      { from: { x: e, y: H - d }, to: { x: W - s, y: H - d } },
      { from: { x: d, y: e }, to: { x: d, y: H - s } },
      { from: { x: W - d, y: s }, to: { x: W - d, y: H - e } },
    );
  }
  return lines;
}
