import { FRAME_COLORS, photoFrame, type PhotoFrameLayout } from './photoFrame';

/** Qualité du JPEG (addendum 0.2 §8). */
export const JPEG_QUALITY = 0.9;

/**
 * Photo de l'image du jeu, encadrée. `render` force un rendu, puis la toile WebGL est recopiée
 * **dans la même tâche** : sans `preserveDrawingBuffer`, son tampon n'est valable que jusqu'à
 * l'affichage (comme `sampleDistinctColors` dans `gameDebug`). Le HUD, en DOM, n'y est pas.
 * `null` si la toile est vide (fenêtre réduite).
 */
export function capturePhoto(
  source: HTMLCanvasElement,
  render: () => void,
  date: string,
): HTMLCanvasElement | null {
  if (source.width === 0 || source.height === 0) return null;
  const layout = photoFrame(source.width, source.height, date);
  const out = document.createElement('canvas');
  out.width = layout.width;
  out.height = layout.height;
  const ctx = out.getContext('2d');
  if (!ctx) return null;
  render();
  const { photo } = layout;
  ctx.drawImage(source, photo.x, photo.y, photo.w, photo.h);
  drawPlanks(ctx, layout);
  drawJoints(ctx, layout);
  drawPegs(ctx, layout);
  drawDate(ctx, layout);
  return out;
}

const line = (ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
};

/** Les quatre planches et le fil du bois. */
function drawPlanks(ctx: CanvasRenderingContext2D, f: PhotoFrameLayout): void {
  for (const plank of f.planks) {
    ctx.beginPath();
    for (const { x, y } of plank.points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = plank.color;
    ctx.fill();
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = FRAME_COLORS.grain;
  ctx.lineWidth = Math.max(1, f.border * 0.04);
  for (const { from, to } of f.grain) line(ctx, from.x, from.y, to.x, to.y);
}

/** Onglets (joints des planches), bord extérieur, et liseré sombre : la photo est posée dedans. */
function drawJoints(ctx: CanvasRenderingContext2D, f: PhotoFrameLayout): void {
  const { border: b, width: W, height: H, photo } = f;
  ctx.strokeStyle = FRAME_COLORS.grain;
  ctx.lineWidth = Math.max(1, b * 0.03);
  line(ctx, 0, 0, b, b);
  line(ctx, W, 0, W - b, b);
  line(ctx, W, H, W - b, H - b);
  line(ctx, 0, H, b, H - b);
  const outer = ctx.lineWidth;
  ctx.strokeRect(outer / 2, outer / 2, W - outer, H - outer);
  ctx.strokeStyle = FRAME_COLORS.edge;
  ctx.lineWidth = Math.max(2, b * 0.08);
  const e = ctx.lineWidth;
  ctx.strokeRect(photo.x - e / 2, photo.y - e / 2, photo.w + e, photo.h + e);
}

/** Une cheville de bois dans chaque coin, avec son reflet. */
function drawPegs(ctx: CanvasRenderingContext2D, f: PhotoFrameLayout): void {
  for (const { x, y, r } of f.pegs) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = FRAME_COLORS.peg;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = FRAME_COLORS.pegShine;
    ctx.fill();
  }
}

function drawDate(ctx: CanvasRenderingContext2D, { date }: PhotoFrameLayout): void {
  ctx.font = `600 ${date.size}px Fredoka, 'Baloo 2', system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = FRAME_COLORS.ink;
  ctx.fillText(date.text, date.x, date.y);
}
