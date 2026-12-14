// Plans vidéo du jeu, image par image (montages de présentation) : l'horloge du jeu est pilotée
// par le script, la vidéo est donc fluide quelle que soit la machine.
//
//   node --experimental-strip-types scripts/film.ts --shots <plans.json> --out <dossier>
//        [--size 1920x1080] [--fps 60] [--only nom,nom] [--stills <n>]
//
// plans.json : [{ "name", "scene": "<paramètres d'URL>", "warm": <s>, "seconds": <s>, "hud"?: true,
//                 "press"?: [{ "at": <s>, "key": "ArrowUp" }] }]
// `warm` : secondes de jeu passées avant la prise. `--stills n` : n images par plan au lieu de la
// vidéo (repérage). Sorties : <dossier>/<nom>.mp4 (sans son) ou <nom>-<i>.jpg.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { createServer } from 'vite';

interface Shot {
  name: string;
  scene: string;
  warm: number;
  seconds: number;
  hud?: boolean;
  press?: { at: number; key: string }[];
}

interface FilmClock {
  manual: boolean;
  step(ms: number): void;
}
type FilmWindow = Window & { __film: FilmClock };

const args = process.argv.slice(2);
const option = (name: string, fallback?: string): string => {
  const i = args.indexOf(`--${name}`);
  const value = i >= 0 ? args[i + 1] : fallback;
  if (value === undefined) throw new Error(`--${name} manquant`);
  return value;
};

const out = option('out');
const fps = Number(option('fps', '60'));
const stills = Number(option('stills', '0'));
const only = option('only', '').split(',').filter(Boolean);
const [width, height] = option('size', '1920x1080').split('x').map(Number) as [number, number];
const shots = (JSON.parse(readFileSync(option('shots'), 'utf8')) as Shot[]).filter(
  (s) => only.length === 0 || only.includes(s.name),
);
mkdirSync(out, { recursive: true });

/** Remplace `requestAnimationFrame` : temps virtuel, avancé par `__film.step`. */
function installClock(): void {
  const native = window.requestAnimationFrame.bind(window);
  let queue: FrameRequestCallback[] = [];
  let now = 1000;
  const film: FilmClock = {
    manual: false,
    step(ms) {
      now += ms;
      const due = queue;
      queue = [];
      for (const cb of due) cb(now);
    },
  };
  (window as unknown as FilmWindow).__film = film;
  window.requestAnimationFrame = (cb) => queue.push(cb);
  const loop = (): void => {
    if (!film.manual) film.step(1000 / 60);
    native(loop);
  };
  native(loop);
}

const step = (page: Page, ms: number, times = 1): Promise<void> =>
  page.evaluate(
    ([d, n]) => {
      for (let i = 0; i < n; i++) (window as unknown as FilmWindow).__film.step(d);
    },
    [ms, times] as const,
  );

async function film(page: Page, base: string, shot: Shot): Promise<void> {
  await page.goto(`${base}/?${shot.scene}`);
  await page.waitForFunction(() => window.__tchou?.ready === true, null, { timeout: 120_000 });
  await page.evaluate(() => {
    (window as unknown as FilmWindow).__film.manual = true;
  });
  if (!shot.hud) await page.addStyleTag({ content: '#hud { visibility: hidden !important; }' });
  for (let left = Math.round(shot.warm * 30); left > 0; left -= 30) {
    await step(page, 1000 / 30, Math.min(30, left));
  }
  const cdp = await page.context().newCDPSession(page);
  const grab = async (): Promise<Buffer> => {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
    return Buffer.from(data, 'base64');
  };
  const frames = Math.round(shot.seconds * fps);
  const every = stills > 0 ? Math.max(1, Math.floor(frames / stills)) : 1;
  const encoder =
    stills > 0
      ? null
      : spawn(
          'ffmpeg',
          `-v error -y -f image2pipe -framerate ${fps} -c:v mjpeg -i - -c:v libx264 -preset medium -crf 14 -pix_fmt yuv420p`
            .split(' ')
            .concat(join(out, `${shot.name}.mp4`)),
          { stdio: ['pipe', 'inherit', 'inherit'] },
        );
  const keys = [...(shot.press ?? [])].sort((a, b) => a.at - b.at);
  for (let i = 0; i < frames; i++) {
    while (keys[0] && keys[0].at <= i / fps) {
      const { key } = keys.shift()!;
      await page.keyboard.down(key);
      await step(page, 1000 / fps);
      await page.keyboard.up(key);
    }
    await step(page, 1000 / fps);
    if (encoder) {
      if (!encoder.stdin.write(await grab())) {
        await new Promise((r) => encoder.stdin.once('drain', r));
      }
    } else if (i % every === 0) {
      writeFileSync(join(out, `${shot.name}-${i / every}.jpg`), await grab());
    }
  }
  if (encoder) {
    const closed = new Promise((r) => encoder.once('close', r));
    encoder.stdin.end();
    await closed;
  }
  await cdp.detach();
}

const server = await createServer({
  logLevel: 'warn',
  server: { port: 5191, strictPort: false },
});
await server.listen();
const base = (server.resolvedUrls?.local[0] ?? 'http://localhost:5191/').replace(/\/$/, '');
const browser = await chromium.launch({
  args: process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu'] : [],
});
try {
  for (const shot of shots) {
    const context = await browser.newContext({ viewport: { width, height }, locale: 'fr-FR' });
    const page = await context.newPage();
    page.on('pageerror', (e) => console.error(`erreur de la page : ${e.message}`));
    await page.addInitScript(installClock);
    const start = Date.now();
    try {
      await film(page, base, shot);
      console.log(`${shot.name} : ${Math.round((Date.now() - start) / 1000)} s`);
    } catch (e) {
      console.error(`${shot.name} : échec, ${(e as Error).message}`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}
