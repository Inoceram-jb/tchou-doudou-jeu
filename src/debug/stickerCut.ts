/**
 * Autocollant découpé (studio de pose, dev) : le rendu d'un jouet, recadré sur ce qu'il montre,
 * entouré d'un bord blanc épais qui suit sa silhouette, avec une ombre douce ; une scène de ciel
 * est posée sur une pastille ronde.
 */
export interface CutOptions {
  /** Côté de l'image (px). */
  readonly size: number;
  /** Pastille ronde derrière le sujet (couleur), pour les scènes de ciel. */
  readonly disc?: string;
  /** Part du diamètre de la pastille occupée par le sujet. */
  readonly fill?: number;
}

/** Bord blanc et ombre, en part du côté. */
const BORDER = 0.04;
const SHADOW = 0.03;
/** Part du diamètre de la pastille occupée par le sujet. */
const IN_DISC = 0.78;

function canvas2d(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('studio : contexte 2D indisponible');
  return [c, ctx];
}

/** Boîte des pixels visibles (alpha > 8) de `src`. */
function opaqueBox(src: HTMLCanvasElement): { x: number; y: number; w: number; h: number } {
  const [, ctx] = canvas2d(Math.max(src.width, src.height));
  ctx.drawImage(src, 0, 0);
  const { data } = ctx.getImageData(0, 0, src.width, src.height);
  let x0 = src.width;
  let y0 = src.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      if ((data[(y * src.width + x) * 4 + 3] ?? 0) <= 8) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) throw new Error('studio : rendu vide');
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Découpe `render` (canvas WebGL au fond transparent) en autocollant carré. */
export function dieCut(render: HTMLCanvasElement, o: CutOptions): HTMLCanvasElement {
  const { size } = o;
  const border = BORDER * size;
  const pad = border + SHADOW * size;
  const [content, cc] = canvas2d(size);
  let fit = size - 2 * pad;
  if (o.disc) {
    const r = size / 2 - pad;
    cc.fillStyle = o.disc;
    cc.beginPath();
    cc.arc(size / 2, size / 2, r, 0, Math.PI * 2);
    cc.fill();
    fit = 2 * r * (o.fill ?? IN_DISC);
  }
  const box = opaqueBox(render);
  const scale = fit / Math.max(box.w, box.h);
  const w = box.w * scale;
  const h = box.h * scale;
  cc.imageSmoothingQuality = 'high';
  cc.drawImage(render, box.x, box.y, box.w, box.h, (size - w) / 2, (size - h) / 2, w, h);

  // Silhouette blanche, puis dilatée en la décalant tout autour : le bord découpé.
  const [white, wc] = canvas2d(size);
  wc.drawImage(content, 0, 0);
  wc.globalCompositeOperation = 'source-in';
  wc.fillStyle = '#FFFFFF';
  wc.fillRect(0, 0, size, size);
  const [outline, oc] = canvas2d(size);
  const steps = 36;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    oc.drawImage(white, Math.cos(a) * border, Math.sin(a) * border);
  }
  oc.drawImage(white, 0, 0);

  const [out, ctx] = canvas2d(size);
  ctx.shadowColor = 'rgba(60, 45, 30, 0.35)';
  ctx.shadowBlur = SHADOW * size * 0.8;
  ctx.shadowOffsetY = SHADOW * size * 0.4;
  ctx.drawImage(outline, 0, 0);
  ctx.shadowColor = 'transparent';
  ctx.drawImage(content, 0, 0);
  return out;
}
