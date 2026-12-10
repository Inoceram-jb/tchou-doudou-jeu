import { CanvasTexture, SRGBColorSpace, type Texture } from 'three';

/**
 * Visages de la Lune et du Soleil (addendum 0.2, V5), dessinés une fois dans des textures :
 * un croissant de lune souriant (œil ouvert, ou clin d'œil) et un soleil souriant (qui rit, les
 * rayons longs ou courts pour les faire battre). Deux formes bien distinctes : un enfant ne
 * doit pas les confondre.
 */

const INK = '#6B4A2E';
const CHEEK = 'rgba(255,140,140,0.55)';

function draw(size: number, paint: (ctx: CanvasRenderingContext2D, s: number) => void): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function halo(ctx: CanvasRenderingContext2D, s: number, color: string, inner: number): void {
  const c = s / 2;
  const g = ctx.createRadialGradient(c, c, s * inner, c, c, s * 0.5);
  g.addColorStop(0, `rgba(${color},0.5)`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
}

/** Œil ouvert (pupille et reflet) ou fermé de bonheur (« ∩ »). */
function eye(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, open: boolean): void {
  if (open) {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = r * 0.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y + r * 0.5, r * 1.1, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Croissant de lune souriant, tourné vers la droite ; `wink` : l'œil fermé. */
export function moonFaceTexture(wink: boolean, size = 256): Texture {
  return draw(size, (ctx, s) => {
    // Le croissant : un grand disque, entamé à droite par un autre ; sa lueur suit sa forme
    // (un halo rond éclairerait la part entamée, qui ressemblerait à une pleine lune).
    const crescent = document.createElement('canvas');
    crescent.width = s;
    crescent.height = s;
    const cc = crescent.getContext('2d');
    if (cc) {
      cc.fillStyle = '#FFF2B8';
      cc.beginPath();
      cc.arc(s * 0.5, s * 0.5, s * 0.36, 0, Math.PI * 2);
      cc.fill();
      cc.globalCompositeOperation = 'destination-out';
      cc.beginPath();
      cc.arc(s * 0.71, s * 0.44, s * 0.31, 0, Math.PI * 2);
      cc.fill();
      ctx.save();
      ctx.shadowColor = 'rgba(255,246,200,0.9)';
      ctx.shadowBlur = s * 0.08;
      ctx.drawImage(crescent, 0, 0);
      ctx.restore();
    }
    // Le visage dans le ventre du croissant.
    dot(ctx, s * 0.27, s * 0.58, s * 0.04, CHEEK);
    eye(ctx, s * 0.31, s * 0.43, s * 0.03, !wink);
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.022;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(s * 0.3, s * 0.55, s * 0.08, Math.PI * 0.1, Math.PI * 0.6);
    ctx.stroke();
  });
}

/** Soleil souriant ; `laugh` : il rit (yeux plissés, bouche ouverte) ; `longRays` : rayons. */
export function sunFaceTexture(laugh: boolean, longRays: boolean, size = 256): Texture {
  return draw(size, (ctx, s) => {
    const c = s / 2;
    halo(ctx, s, '255,225,140', 0.3);
    // Douze rayons arrondis.
    ctx.fillStyle = '#FFB938';
    const tip = s * (longRays ? 0.47 : 0.41);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const side = Math.PI / 24;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a - side) * s * 0.27, c + Math.sin(a - side) * s * 0.27);
      ctx.lineTo(c + Math.cos(a) * tip, c + Math.sin(a) * tip);
      ctx.lineTo(c + Math.cos(a + side) * s * 0.27, c + Math.sin(a + side) * s * 0.27);
      ctx.closePath();
      ctx.fill();
    }
    dot(ctx, c, c, s * 0.29, '#F5A623');
    dot(ctx, c, c, s * 0.27, '#FFD84A');
    dot(ctx, s * 0.38, s * 0.56, s * 0.045, CHEEK);
    dot(ctx, s * 0.62, s * 0.56, s * 0.045, CHEEK);
    eye(ctx, s * 0.42, s * 0.45, s * 0.028, !laugh);
    eye(ctx, s * 0.58, s * 0.45, s * 0.028, !laugh);
    if (laugh) {
      // Bouche grande ouverte, langue rose.
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(c, s * 0.54, s * 0.09, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      dot(ctx, c, s * 0.6, s * 0.035, '#FF8A8A');
      return;
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = s * 0.022;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(c, s * 0.52, s * 0.09, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  });
}

/**
 * Éclat du Soleil du désert (addendum 0.4, jalon B) : un grand halo chaud et
 * seize longs rayons doux, posé derrière le visage en mélange additif, pour montrer qu'il brille
 * plus fort.
 */
export function sunGlowTexture(size = 256): Texture {
  return draw(size, (ctx, s) => {
    const c = s / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,240,190,0.9)');
    g.addColorStop(0.3, 'rgba(255,220,140,0.45)');
    g.addColorStop(1, 'rgba(255,200,110,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
      const tip = s * (i % 2 ? 0.4 : 0.49);
      const side = Math.PI / 30;
      const ray = ctx.createLinearGradient(c, c, c + Math.cos(a) * tip, c + Math.sin(a) * tip);
      ray.addColorStop(0, 'rgba(255,236,170,0.55)');
      ray.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.fillStyle = ray;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a - side) * s * 0.12, c + Math.sin(a - side) * s * 0.12);
      ctx.lineTo(c + Math.cos(a) * tip, c + Math.sin(a) * tip);
      ctx.lineTo(c + Math.cos(a + side) * s * 0.12, c + Math.sin(a + side) * s * 0.12);
      ctx.closePath();
      ctx.fill();
    }
  });
}

/** Verre arrondi des lunettes : plus large en haut, comme des lunettes de plage. */
function lens(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y - h / 2);
  ctx.lineTo(x + w / 2, y - h / 2);
  ctx.quadraticCurveTo(x + w / 2, y + h / 2, x + w * 0.1, y + h / 2);
  ctx.lineTo(x - w * 0.1, y + h / 2);
  ctx.quadraticCurveTo(x - w / 2, y + h / 2, x - w / 2, y - h / 2);
  ctx.closePath();
}

/**
 * Lunettes de soleil du Soleil en mer (addendum 0.4, jalon D) : dessinées dans le
 * repère de `sunFaceTexture` (même taille de plan), les verres tombent sur ses yeux. Verres
 * noirs bleutés, un reflet blanc en biais sur chacun, monture noire, branches vers les côtés.
 */
export function sunglassesTexture(size = 256): Texture {
  return draw(size, (ctx, s) => {
    const y = s * 0.445;
    const w = s * 0.135;
    const h = s * 0.095;
    ctx.strokeStyle = '#151924';
    ctx.lineCap = 'round';
    ctx.lineWidth = s * 0.018;
    // Les branches, jusqu'au bord du Soleil, et le pont.
    ctx.beginPath();
    ctx.moveTo(s * 0.35, y - h * 0.35);
    ctx.lineTo(s * 0.245, y - h * 0.6);
    ctx.moveTo(s * 0.65, y - h * 0.35);
    ctx.lineTo(s * 0.755, y - h * 0.6);
    ctx.moveTo(s * 0.47, y - h * 0.3);
    ctx.quadraticCurveTo(s * 0.5, y - h * 0.55, s * 0.53, y - h * 0.3);
    ctx.stroke();
    for (const x of [s * 0.415, s * 0.585]) {
      const g = ctx.createLinearGradient(x, y - h / 2, x, y + h / 2);
      g.addColorStop(0, '#2B3550');
      g.addColorStop(1, '#10131C');
      ctx.fillStyle = g;
      lens(ctx, x, y, w, h);
      ctx.fill();
      ctx.lineWidth = s * 0.014;
      ctx.stroke();
      // Le reflet : une bande blanche en biais, et un petit point.
      ctx.save();
      lens(ctx, x, y, w, h);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(x - w * 0.32, y + h * 0.5);
      ctx.lineTo(x - w * 0.12, y + h * 0.5);
      ctx.lineTo(x + w * 0.12, y - h * 0.5);
      ctx.lineTo(x - w * 0.08, y - h * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      dot(ctx, x + w * 0.26, y - h * 0.18, s * 0.009, 'rgba(255,255,255,0.9)');
    }
  });
}
