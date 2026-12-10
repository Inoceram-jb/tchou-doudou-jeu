// Détourage fond magenta uni (#FF00FF) → WebP (ou PNG) transparent optimisé, par Chromium
// sans nouvelle dépendance (addendum 0.5 §3.7, C1).
//
//   node --experimental-strip-types --disable-warning=ExperimentalWarning scripts/cutout.ts \
//     <entrée.png> <sortie.webp> [--width 800] [--quality 0.82] [--trim] [--bg-dist 135]
//
// Algorithme :
//   1. Échantillonnage de la couleur de fond aux 4 coins (repli #FF00FF).
//   2. Flood-fill depuis les bords (fond extérieur) + graines magenta pur (trous intérieurs :
//      lettres A/B, espaces entre pattes/roues) sans toucher au violet ni au museau pêche.
//   3. Bord doux (anti-aliasing) + décontamination couleur par les voisins opaques (zéro halo rose).
//   4. Recadrage optionnel (--trim, marge 4 px), redimensionnement haute qualité et encodage WebP.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname } from 'node:path';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const hasFlag = (name: string): boolean => args.includes(name);
const flagValue = (name: string): string | null => {
  const i = args.indexOf(name);
  return i >= 0 ? (args[i + 1] ?? null) : null;
};
const VALUE_FLAGS = new Set(['--width', '--quality', '--bg-dist', '--hole-dist']);
const positional = args.filter(
  (a, i) => !a.startsWith('--') && !VALUE_FLAGS.has(args[i - 1] ?? ''),
);
const [input, output] = positional;

if (!input || !output) {
  console.error(
    'usage : cutout.ts <entrée> <sortie.webp|png> [--width 800] [--quality 0.82] [--trim] [--bg-dist 135]',
  );
  process.exit(1);
}

const width = Number(flagValue('--width') ?? 0);
const quality = Number(flagValue('--quality') ?? 0.82);
const bgDistMax = Number(flagValue('--bg-dist') ?? 135);
const holeDistMax = Number(flagValue('--hole-dist') ?? 78);
const trim = hasFlag('--trim');

const ext = extname(input).toLowerCase();
const inMime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : `image/${ext.slice(1)}`;
const outMime = extname(output).toLowerCase() === '.png' ? 'image/png' : 'image/webp';
const source = `data:${inMime};base64,${readFileSync(input).toString('base64')}`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const result = await page.evaluate(
    async ({ src, targetW, q, mime, maxDist, maxHole, doTrim }) => {
      const img = new Image();
      img.src = src;
      await img.decode();

      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, w, h);
      const data = imageData.data;

      // 1. Vérifier si l'image a déjà un fond transparent aux 4 coins (canal alpha natif).
      const patch = Math.min(8, Math.floor(Math.min(w, h) / 10));
      const corners: [number, number][] = [
        [0, 0],
        [w - patch, 0],
        [0, h - patch],
        [w - patch, h - patch],
      ];
      let transparentCorners = 0;
      let cornerSamples = 0;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sc = 0;
      // Repli : la couleur moyenne des coins opaques (un fond framboise plutôt que magenta pur,
      // comme ceux de Grok, 0.7 D6).
      let ar = 0;
      let ag = 0;
      let ab = 0;
      let ac = 0;
      for (const [cx, cy] of corners) {
        for (let y = cy; y < cy + patch; y++) {
          for (let x = cx; x < cx + patch; x++) {
            const idx = (y * w + x) * 4;
            cornerSamples++;
            if ((data[idx + 3] ?? 255) < 16) {
              transparentCorners++;
              continue;
            }
            const r = data[idx] ?? 0;
            const g = data[idx + 1] ?? 0;
            const b = data[idx + 2] ?? 0;
            ar += r;
            ag += g;
            ab += b;
            ac++;
            if (Math.min(r, b) - g > 140) {
              sr += r;
              sg += g;
              sb += b;
              sc++;
            }
          }
        }
      }
      const alreadyTransparent = transparentCorners > cornerSamples * 0.8;
      const bgR = sc > 0 ? sr / sc : ac > 0 ? ar / ac : 255;
      const bgG = sc > 0 ? sg / sc : ac > 0 ? ag / ac : 0;
      const bgB = sc > 0 ? sb / sc : ac > 0 ? ab / ac : 255;

      if (!alreadyTransparent) {
        const total = w * h;
        const bgMask = new Uint8Array(total);
        const distToBg = (i: number): number => {
          const p = i * 4;
          const dr = (data[p] ?? 0) - bgR;
          const dg = (data[p + 1] ?? 0) - bgG;
          const db = (data[p + 2] ?? 0) - bgB;
          return Math.hypot(dr, dg, db);
        };
        const magentaExcess = (i: number): number => {
          const p = i * 4;
          return Math.min(data[p] ?? 0, data[p + 2] ?? 0) - (data[p + 1] ?? 0);
        };
        const isSoftBg = (i: number): boolean => {
          const d = distToBg(i);
          const m = magentaExcess(i);
          return d < maxDist || (m > 115 && d < maxDist + 40);
        };

        // 2. Flood-fill fond extérieur + trous intérieurs franchement magenta.
        const queue = new Int32Array(total);
        let head = 0;
        let tail = 0;
        const enqueue = (idx: number): void => {
          if (bgMask[idx] === 1) return;
          bgMask[idx] = 1;
          queue[tail++] = idx;
        };

        for (let x = 0; x < w; x++) {
          if (isSoftBg(x)) enqueue(x);
          const bot = (h - 1) * w + x;
          if (isSoftBg(bot)) enqueue(bot);
        }
        for (let y = 1; y < h - 1; y++) {
          const left = y * w;
          const right = left + w - 1;
          if (isSoftBg(left)) enqueue(left);
          if (isSoftBg(right)) enqueue(right);
        }

        const flood = (): void => {
          while (head < tail) {
            const cur = queue[head++]!;
            const x = cur % w;
            const y = (cur - x) / w;
            if (x > 0 && bgMask[cur - 1] === 0 && isSoftBg(cur - 1)) enqueue(cur - 1);
            if (x + 1 < w && bgMask[cur + 1] === 0 && isSoftBg(cur + 1)) enqueue(cur + 1);
            if (y > 0 && bgMask[cur - w] === 0 && isSoftBg(cur - w)) enqueue(cur - w);
            if (y + 1 < h && bgMask[cur + w] === 0 && isSoftBg(cur + w)) enqueue(cur + w);
          }
        };
        flood();

        // Trous intérieurs (ex. boucles de A/B, espaces sous les roues) : graines magenta très pur.
        for (let i = 0; i < total; i++) {
          if (bgMask[i] === 0 && distToBg(i) < maxHole && magentaExcess(i) > 155) {
            enqueue(i);
          }
        }
        flood();

        // 3. Distance au fond (1..3 px) pour lissage alpha + décontamination couleur.
        const edgeDist = new Uint8Array(total);
        edgeDist.fill(255);
        head = 0;
        tail = 0;
        for (let i = 0; i < total; i++) {
          if (bgMask[i] === 1) {
            edgeDist[i] = 0;
            data[i * 4 + 3] = 0;
            queue[tail++] = i;
          }
        }
        while (head < tail) {
          const cur = queue[head++]!;
          const d = edgeDist[cur]!;
          if (d >= 3) continue;
          const x = cur % w;
          const y = (cur - x) / w;
          const neighbors = [
            x > 0 ? cur - 1 : -1,
            x + 1 < w ? cur + 1 : -1,
            y > 0 ? cur - w : -1,
            y + 1 < h ? cur + w : -1,
          ];
          for (const nb of neighbors) {
            if (nb >= 0 && edgeDist[nb]! > d + 1) {
              edgeDist[nb] = d + 1;
              queue[tail++] = nb;
            }
          }
        }

        // Décontamination des bords (halo magenta → couleur des voisins intérieurs sains).
        const orig = new Uint8ClampedArray(data);
        for (let i = 0; i < total; i++) {
          const ed = edgeDist[i]!;
          if (ed === 0 || ed > 3) continue;
          const p = i * 4;
          const m = magentaExcess(i);
          const d = distToBg(i);

          // Alpha doux sur la frange de 1–2 px si trace de magenta.
          if (ed === 1) {
            if (m > 75 || d < maxDist + 45) {
              const t = Math.max(0, Math.min(1, (d - maxDist) / 65));
              data[p + 3] = Math.round(255 * t * t);
            } else if (m > 35) {
              data[p + 3] = Math.round(255 * Math.max(0.25, 1 - (m - 35) / 80));
            }
          } else if (ed === 2 && m > 70) {
            data[p + 3] = Math.round(255 * Math.max(0.4, 1 - (m - 70) / 90));
          }

          // Déspill couleur si trace de magenta sur le bord (1..3 px).
          if (m > 22) {
            const x = i % w;
            const y = (i - x) / w;
            let nr = 0;
            let ng = 0;
            let nbSum = 0;
            let nc = 0;
            for (let dy = -2; dy <= 2; dy++) {
              const ny = y + dy;
              if (ny < 0 || ny >= h) continue;
              for (let dx = -2; dx <= 2; dx++) {
                const nx = x + dx;
                if (nx < 0 || nx >= w) continue;
                const ni = ny * w + nx;
                if (edgeDist[ni]! >= 3) {
                  const np = ni * 4;
                  const nm = Math.min(orig[np]!, orig[np + 2]!) - orig[np + 1]!;
                  if (nm < 35) {
                    nr += orig[np]!;
                    ng += orig[np + 1]!;
                    nbSum += orig[np + 2]!;
                    nc++;
                  }
                }
              }
            }
            if (nc > 0) {
              const blend = Math.min(1, (m - 15) / 70);
              data[p] = Math.round(orig[p]! * (1 - blend) + (nr / nc) * blend);
              data[p + 1] = Math.round(orig[p + 1]! * (1 - blend) + (ng / nc) * blend);
              data[p + 2] = Math.round(orig[p + 2]! * (1 - blend) + (nbSum / nc) * blend);
            } else {
              // Repli : abaisser le magenta pur vers la luminance verte locale.
              const g = orig[p + 1]!;
              const cap = g + 22;
              if (orig[p]! > cap && orig[p + 2]! > cap) {
                data[p] = Math.round((orig[p]! + cap) / 2);
                data[p + 2] = Math.round((orig[p + 2]! + cap) / 2);
              }
            }
          }
        }

        ctx.putImageData(imageData, 0, 0);
      }

      // 4. Recadrage optionnel (--trim) + redimensionnement.
      let sx = 0;
      let sy = 0;
      let sw = w;
      let sh = h;
      if (doTrim) {
        let minX = w;
        let minY = h;
        let maxX = -1;
        let maxY = -1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if ((data[(y * w + x) * 4 + 3] ?? 0) > 12) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX >= minX && maxY >= minY) {
          const pad = 4;
          sx = Math.max(0, minX - pad);
          sy = Math.max(0, minY - pad);
          sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
          sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);
        }
      }

      const scale = targetW > 0 && targetW < sw ? targetW / sw : 1;
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(sw * scale));
      out.height = Math.max(1, Math.round(sh * scale));
      const octx = out.getContext('2d')!;
      octx.imageSmoothingQuality = 'high';
      octx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);

      return {
        url: out.toDataURL(mime, q),
        w: out.width,
        h: out.height,
        bgRgb: [Math.round(bgR), Math.round(bgG), Math.round(bgB)],
      };
    },
    {
      src: source,
      targetW: width,
      q: quality,
      mime: outMime,
      maxDist: bgDistMax,
      maxHole: holeDistMax,
      doTrim: trim,
    },
  );

  mkdirSync(dirname(output), { recursive: true });
  const bytes = Buffer.from(result.url.slice(result.url.indexOf(',') + 1), 'base64');
  writeFileSync(output, bytes);
  console.log(
    `${output} : ${result.w}×${result.h}, ${(bytes.length / 1024).toFixed(1)} Ko (bg rgb(${result.bgRgb.join(',')}))`,
  );
} finally {
  await browser.close();
}
