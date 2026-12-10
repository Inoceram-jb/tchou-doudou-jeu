// Téléphone Android branché en USB (addendum 0.8 §3, « Débogage ») : le jeu sur son Chrome,
// piloté par DevTools depuis le PC, pour mesurer et capturer.
//
//   npm run android -- setup        # redirections (jeu : 5180, DevTools : 9222), écran éveillé, paysage
//   npm run android -- suite        # campagne, ville, nuit, averse : i/s, niveau, draw calls, son, capture
//   npm run android -- measure --scene "<paramètres>" [--label <nom>]   # une scène
//   npm run android -- soak [--minutes 10]   # campagne : i/s et température toutes les 30 s
//   npm run android -- check        # vrais touchers : gros A, sifflet, son, levier, dépôt à
//                                   # l'arrêt, coin 3 s → addition
//   npm run android -- screen [--port 4173]   # page déjà ouverte : taille de l'écran, commandes en cm
//   npm run android -- restore      # veille et rotation d'origine (portrait, pas d'écran toujours allumé)
//
// Préalables : débogage USB autorisé, téléphone déverrouillé ; serveur de dev ouvert au réseau
// (`npx vite --host --port 5180`). Options : --warm <s> (stabilisation du niveau de qualité,
// 30 par défaut), --seconds <s> (mesure, 15). Captures : captures/<date>/android-<nom>.png.
// Le script ne s'attache qu'à l'onglet du jeu (un client CDP minimal : Playwright, lui, s'attache
// à tous les onglets du téléphone et se bloque).
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ADB = join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk', 'platform-tools', 'adb.exe');
const PORT = 5180;
const DEVTOOLS = `http://localhost:9222`;
// Sans `debug` : l'overlay (grand calque mis à jour 4 fois par seconde) fausserait la mesure ;
// le crochet `window.__tchou` existe en dev.
const BASE = `http://localhost:${PORT}/?jouer&seed=7&nodepot&autodrive`;

/** Les quatre conditions du jalon A (addendum 0.8 §4). */
const SUITE: readonly { label: string; scene: string }[] = [
  { label: 'campagne', scene: 'biome=countryside&time=150' },
  { label: 'ville', scene: 'biome=city&time=150' },
  { label: 'nuit', scene: 'biome=countryside&time=480' },
  { label: 'averse', scene: 'biome=countryside&time=150&weather=rain' },
];

const adb = (...args: string[]): string => execFileSync(ADB, args, { encoding: 'utf8' }).trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const round = (v: number) => Math.round(v * 10) / 10;

/** Température de la batterie, en °C. */
function batteryCelsius(): number {
  const m = /temperature: (\d+)/.exec(adb('shell', 'dumpsys', 'battery'));
  return m ? Number(m[1]) / 10 : Number.NaN;
}

function setup(): void {
  adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`);
  adb('forward', 'tcp:9222', 'localabstract:chrome_devtools_remote');
  adb('shell', 'svc', 'power', 'stayon', 'usb');
  adb('shell', 'settings', 'put', 'system', 'user_rotation', '1');
  adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
  const locked = /isKeyguardShowing=true/.test(adb('shell', 'dumpsys', 'window'));
  console.log(locked ? 'Téléphone verrouillé : le déverrouiller.' : 'Prêt.');
}

function restore(): void {
  adb('shell', 'svc', 'power', 'stayon', 'false');
  adb('shell', 'settings', 'put', 'system', 'user_rotation', '0');
  console.log('Veille et rotation d’origine remises.');
}

/** Un onglet piloté par le protocole DevTools (commandes numérotées, réponses attendues). */
class Tab {
  private next = 1;
  private readonly waiting = new Map<
    number,
    (msg: { result?: unknown; error?: unknown }) => void
  >();

  private readonly ws: WebSocket;

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener('message', (e) => {
      const msg = JSON.parse(String(e.data)) as { id?: number; result?: unknown; error?: unknown };
      if (msg.id !== undefined) this.waiting.get(msg.id)?.(msg);
    });
  }

  /**
   * L'onglet du jeu (déjà ouvert sur `port`), sinon un nouvel onglet ; sur un autre port que celui
   * du serveur de dev (jeu installé), la page doit déjà être ouverte.
   */
  static async open(port = PORT): Promise<Tab> {
    type Target = { type: string; url: string; webSocketDebuggerUrl: string };
    const find = async (): Promise<Target | undefined> => {
      const list = (await (await fetch(`${DEVTOOLS}/json/list`)).json()) as Target[];
      return list.find((t) => t.type === 'page' && t.url.includes(`:${port}/`));
    };
    let target = await find();
    if (!target && port === PORT) {
      // Chrome Android refuse `/json/new` : l'onglet s'ouvre par un intent.
      adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', `'${BASE}'`);
      for (let i = 0; i < 30 && !target; i++) {
        await sleep(500);
        target = await find();
      }
    }
    if (!target) throw new Error('onglet du jeu introuvable sur le téléphone');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    return new Tab(ws);
  }

  send<T = unknown>(method: string, params: object = {}): Promise<T> {
    const id = this.next++;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.waiting.set(id, (msg) => {
        this.waiting.delete(id);
        if (msg.error) reject(new Error(`${method} : ${JSON.stringify(msg.error)}`));
        else resolve(msg.result as T);
      });
    });
  }

  /** Évalue une expression dans la page (promesses attendues), en rend la valeur. */
  async evaluate<T>(expression: string): Promise<T> {
    const r = await this.send<{ result: { value: T }; exceptionDetails?: { text: string } }>(
      'Runtime.evaluate',
      { expression, awaitPromise: true, returnByValue: true },
    );
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  }

  /** Un doigt posé puis levé (un vrai toucher : il vaut activation, le son démarre). */
  async tap(x: number, y: number): Promise<void> {
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  close(): void {
    this.ws.close();
  }
}

/** Attend que le jeu soit prêt (une minute au plus). */
async function waitReady(tab: Tab): Promise<void> {
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    const ready = await tab.evaluate<boolean>('window.__tchou?.ready === true').catch(() => false);
    if (ready) return;
  }
  throw new Error('le jeu ne démarre pas sur le téléphone');
}

/** Ouvre la scène, touche l'écran (activation : le son démarre), attend le niveau de qualité. */
async function open(tab: Tab, scene: string, warmSeconds: number): Promise<void> {
  await tab.send('Page.navigate', { url: `${BASE}&${scene}` });
  await waitReady(tab);
  const size = await tab.evaluate<{ w: number; h: number }>('({ w: innerWidth, h: innerHeight })');
  await tab.tap(size.w * 0.5, size.h * 0.3);
  await sleep(warmSeconds * 1000);
}

/** Images par seconde mesurées par requestAnimationFrame (moyenne, 95e centile, pire image). */
const FRAMES = (ms: number) => `new Promise((resolve) => {
  const times = [];
  const loop = (t) => {
    times.push(t);
    if (t - times[0] < ${ms}) return requestAnimationFrame(loop);
    const gaps = times.slice(1).map((v, i) => v - times[i]).sort((a, b) => a - b);
    resolve({
      fps: (gaps.length * 1000) / (times[times.length - 1] - times[0]),
      p95: gaps[Math.floor(gaps.length * 0.95)] ?? 0,
      worst: gaps[gaps.length - 1] ?? 0,
    });
  };
  requestAnimationFrame(loop);
})`;

const GAME = `(() => {
  const s = window.__tchou.state();
  return {
    quality: s.quality,
    drawCalls: s.drawCalls,
    triangles: s.triangles,
    touch: s.touchMode === 1,
    sound: s.soundRunning === 1,
    storage: s.storagePersisted === 1,
    screen: innerWidth + '×' + innerHeight + ' @' + devicePixelRatio.toFixed(2),
  };
})()`;

interface Frames {
  fps: number;
  p95: number;
  worst: number;
}

async function measure(tab: Tab, label: string, scene: string, o: Options): Promise<void> {
  await open(tab, scene, o.warm);
  const f = await tab.evaluate<Frames>(FRAMES(o.seconds * 1000));
  const game = await tab.evaluate<Record<string, unknown>>(GAME);
  const dir = join('captures', new Date().toLocaleDateString('sv-SE'));
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `android-${label}.png`);
  // L'écran réel (barres du système et de Chrome comprises) : la capture de DevTools ajoute une
  // bande vide sous la page.
  writeFileSync(file, execFileSync(ADB, ['exec-out', 'screencap', '-p']));
  const frames = { fps: round(f.fps), p95ms: round(f.p95), worstMs: round(f.worst) };
  console.log(JSON.stringify({ label, ...frames, ...game, batteryC: batteryCelsius(), file }));
}

async function soak(tab: Tab, o: Options): Promise<void> {
  await open(tab, SUITE[0]!.scene, 0);
  const start = Date.now();
  while (Date.now() - start < o.minutes * 60_000) {
    const f = await tab.evaluate<Frames>(FRAMES(o.seconds * 1000));
    const { quality } = await tab.evaluate<{ quality: number }>(GAME);
    const minute = round((Date.now() - start) / 60_000);
    console.log(JSON.stringify({ minute, fps: round(f.fps), quality, batteryC: batteryCelsius() }));
    await sleep(Math.max(0, 30_000 - o.seconds * 1000));
  }
}

/** Centre d'un élément visible de la page, `null` s'il n'y est pas. */
const centre = (tab: Tab, selector: string) =>
  tab.evaluate<{ x: number; y: number } | null>(`(() => {
    const r = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect();
    return r && r.width > 0 ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  })()`);

/** De vrais touchers sur le téléphone : le gros A démarre, X siffle, le coin 3 s ouvre l'addition. */
async function check(tab: Tab): Promise<void> {
  await tab.send('Page.navigate', { url: `http://localhost:${PORT}/?jouer&seed=7&nodepot` });
  await waitReady(tab);
  const report = (name: string, ok: boolean) => console.log(`${ok ? 'ok ' : 'NON'} ${name}`);
  const touchActions = () =>
    tab.evaluate<string[]>(
      `window.__tchou.actions.filter((e) => e.device === 'touch').map((e) => e.action)`,
    );
  report('mode tactile', await tab.evaluate<boolean>(`window.__tchou.state().touchMode === 1`));
  const start = await centre(tab, '.hud-start-a');
  if (start) await tab.tap(start.x, start.y);
  await sleep(1500);
  report(
    'gros A : le train part',
    await tab.evaluate<boolean>(`window.__tchou.state().notch === 1`),
  );
  const whistle = await centre(tab, '.hud-button-x');
  if (whistle) await tab.tap(whistle.x, whistle.y);
  await sleep(1500);
  report('X : le sifflet', (await touchActions()).includes('WHISTLE'));
  report('son', await tab.evaluate<boolean>(`window.__tchou.state().soundRunning === 1`));
  await checkLever(tab, report);
  const corner = await centre(tab, '[data-testid="touch-corner"]');
  const gate = `document.querySelector('[data-testid="parent-gate"]')?.checkVisibility() === true`;
  if (corner) {
    await tab.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [corner] });
    await sleep(1500);
    report('coin : rien avant 3 s', !(await tab.evaluate<boolean>(gate)));
    await sleep(2500);
    report('coin 3 s : l’addition', await tab.evaluate<boolean>(gate));
    await tab.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else report('coin', false);
}

/**
 * Le levier (0.8 B) : 🐆 touché, puis glissé jusqu'à l'arrêt ; à l'arrêt, le bouton du dépôt.
 * L'écran réel est gardé dans `captures/<date>/android-levier.png`.
 */
async function checkLever(tab: Tab, report: (name: string, ok: boolean) => void): Promise<void> {
  const state = (expr: string) =>
    tab.evaluate<boolean>(`(() => { const s = window.__tchou.state(); return ${expr}; })()`);
  const fast = await centre(tab, '.lever-notch[data-notch="3"]');
  const stop = await centre(tab, '.lever-notch[data-notch="0"]');
  if (!fast || !stop) return report('levier', false);
  await tab.tap(fast.x, fast.y);
  await sleep(2000);
  report('levier : le guépard touché', await state('s.notch === 3'));
  await tab.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [fast] });
  for (let i = 1; i <= 6; i++) {
    const y = fast.y + ((stop.y - fast.y) * i) / 6;
    await tab.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: fast.x, y }],
    });
    await sleep(60);
  }
  await tab.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(4000);
  report('levier glissé jusqu’à l’arrêt', await state('s.notch === 0 && s.speed === 0'));
  report('à l’arrêt : le dépôt', (await centre(tab, '[data-testid="touch-depot"]')) !== null);
  const dir = join('captures', new Date().toLocaleDateString('sv-SE'));
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'android-levier.png'),
    execFileSync(ADB, ['exec-out', 'screencap', '-p']),
  );
}

/** Hauteur affichée de chaque commande au doigt (px CSS), `0` si elle n'est pas à l'écran. */
const CONTROLS = `(() => {
  const h = (s) => document.querySelector(s)?.getBoundingClientRect().height ?? 0;
  return {
    w: innerWidth, h: innerHeight, dpr: devicePixelRatio,
    sizes: {
      cran: h('.lever-notch[data-notch="2"]'), pastille: h('.lever-puck'),
      sifflet: h('.hud-button-x .pastille'), vue: h('.hud-button-y .pastille'),
      phares: h('.touch-lights'), depot: h('.touch-depot'), aiguillage: h('.junction-arrow'),
    },
  };
})()`;

/**
 * L'écran de la page ouverte (jeu installé : `--port 4173`) : taille en px CSS, et la hauteur
 * réelle des commandes au doigt, en cm (densité physique de l'écran : `dumpsys display`).
 */
async function screen(tab: Tab): Promise<void> {
  const dpi = Number(/yDpi=([\d.]+)/.exec(adb('shell', 'dumpsys', 'display'))?.[1]);
  const r = await tab.evaluate<{
    w: number;
    h: number;
    dpr: number;
    sizes: Record<string, number>;
  }>(CONTROLS);
  const cm = (px: number) => round(((px * r.dpr) / dpi) * 2.54);
  const sizes = Object.entries(r.sizes).map(([k, px]) => `${k} ${round(px)} px = ${cm(px)} cm`);
  console.log(`écran ${r.w}×${r.h} px CSS @${round(r.dpr)} (${round(dpi)} ppp)`);
  console.log(sizes.join('\n'));
}

interface Options {
  command: string;
  scene: string;
  label: string;
  warm: number;
  seconds: number;
  minutes: number;
  port: number;
}

function parseArgs(argv: readonly string[]): Options {
  const o: Options = {
    command: argv[0] ?? '',
    scene: SUITE[0]!.scene,
    label: 'scene',
    warm: 30,
    seconds: 15,
    minutes: 10,
    port: PORT,
  };
  for (let i = 1; i < argv.length; i++) {
    const value = argv[i + 1] ?? '';
    if (argv[i] === '--scene') o.scene = value;
    else if (argv[i] === '--label') o.label = value;
    else if (argv[i] === '--warm') o.warm = Number(value);
    else if (argv[i] === '--seconds') o.seconds = Number(value);
    else if (argv[i] === '--minutes') o.minutes = Number(value);
    else if (argv[i] === '--port') o.port = Number(value);
    else continue;
    i++;
  }
  return o;
}

async function main(): Promise<void> {
  const o = parseArgs(process.argv.slice(2));
  if (o.command === 'setup') return setup();
  if (o.command === 'restore') return restore();
  const tab = await Tab.open(o.port);
  try {
    if (o.command === 'suite') for (const s of SUITE) await measure(tab, s.label, s.scene, o);
    else if (o.command === 'measure') await measure(tab, o.label, o.scene, o);
    else if (o.command === 'soak') await soak(tab, o);
    else if (o.command === 'check') await check(tab);
    else if (o.command === 'screen') await screen(tab);
    else throw new Error('commande : setup | suite | measure | soak | check | screen | restore');
  } finally {
    tab.close();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
