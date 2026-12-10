// Outil de capture (addendum 0.1.1 §A2) : voir vraiment ce que voit l'enfant.
//
//   npm run capture -- --scene "<paramètres d'URL>" [--out <nom>] [--size 960x540]
//                      [--now <ms>] [--save <fichier.json>] [--zoom <data-testid>]
//                      [--hud-class <classe>] [--click moon|sun] [--press <touche> …]
//                      [--wait-for <sélecteur>]   (après les appuis : cet élément visible)
//                      [--print <clé,…>] [--pad xbox|playstation|nintendo|generic …]
//                      [--bindings]   (menu parent ouvert sur le panneau des touches)
//                      [--photo]      (le copilote prend une photo : <nom>-vignette.png, <nom>-photo.jpg)
//                      [--album]      (menu parent ouvert sur l'album des photos)
//                      [--menu menu|gate|album] (menu parent, invite, autocollants du parent)
//                      [--no-hud]     (le monde seul, sans HUD ni prénom)
//                      [--css "<règles>" …] (CSS ajouté avant la capture : fond de maquette)
//   npm run capture -- --site [--touch] [--size 390x844] [--save <fichier.json>]   (page d'accueil)
//                      [--full] (toute la page) [--sky day|night] [--lang fr|en]
//   npm run capture:gallery                         (toute la galerie + planche-contact)
//   npm run capture:gallery -- --hat cap --out v3-apres   (locos avec conducteur, dossier à part)
//   npm run capture:gallery -- --items umbrella --out b-parapluies   (seulement ces modèles)
//
// Exemple : npm run capture -- --scene "seed=7&biome=forest&hour=9&view=chase&freeze=1&advance=20"
// --now : heure de la page figée (`Date.now`, ms) ; --save : sauvegarde posée avant le
// chargement (scripts/scenes/*.json) ; --zoom : en plus, un gros plan net de cet élément du HUD
// (`<nom>-zoom.png`, l'élément fait plus de 60 % de la hauteur) ; --hud-class : classe ajoutée au
// HUD avant la capture, pour un état difficile à provoquer (ex. `pad-lost`, manette perdue).
// Le serveur de dev est lancé par le script (port libre), puis Chromium sans GPU.
// Sorties dans captures/<date>/ (ignoré par git).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { twoFrames, withDevPage } from './lib/devPage.ts';

const MENU_VIEWS = ['menu', 'gate', 'album'] as const;
type MenuView = (typeof MENU_VIEWS)[number];

interface Options {
  scene: string | null;
  gallery: boolean;
  /** Page d'accueil (addendum 0.5), à la taille de `--size`, avec la sauvegarde de `--save`. */
  site: boolean;
  /** Écran tactile sans survol (téléphone, tablette). */
  touch: boolean;
  /** Page d'accueil : toute la page, pas seulement l'écran (`--full`). */
  full: boolean;
  /** Page d'accueil : de jour ou de nuit, quelle que soit l'heure (`--sky night`). */
  sky: 'day' | 'night' | null;
  /** Page d'accueil : sa langue (`--lang en`, addendum 1.0) ; `null` : français. */
  lang: string | null;
  out: string | null;
  width: number;
  height: number;
  now: number | null;
  save: string | null;
  zoom: string | null;
  hudClass: string | null;
  /** Galerie : chapeau du conducteur des locos (`?hat=`). */
  hat: string | null;
  /** Galerie : seulement les modèles dont le nom commence ainsi (`--items umbrella`). */
  items: string | null;
  /** Clic du copilote sur un astre avant la capture. */
  click: 'moon' | 'sun' | null;
  /** Touches de J1 appuyées avant la capture, dans l'ordre (`--press KeyC`, répétable). */
  press: string[];
  /** Après les appuis, attendre que cet élément soit visible (`--wait-for ".hud-button-a.hint"`). */
  waitFor: string | null;
  /** Valeurs de `__tchou.state()` affichées après la capture (`--print cameraShot,frontS`). */
  print: string[];
  /** Manettes simulées (`--pad playstation`, répétable) : la 1re devient J1, la 2e le copilote. */
  pads: PadFamily[];
  /** Menu parent ouvert sur le panneau des touches avant la capture (`--bindings`). */
  bindings: boolean;
  /** Photo-souvenir prise par le copilote (pavé 9) avant la capture (`--photo`). */
  photo: boolean;
  /** Menu parent ouvert sur l'album des photos avant la capture (`--album`). */
  album: boolean;
  /** Menu parent, invite ou album d'autocollants du parent ouverts (`--menu gate`). */
  menu: MenuView | null;
  /** Capture quand une cinématique de surprise est à l'écran (`--surprise`, avec `unlock=`). */
  surprise: boolean;
  /** HUD masqué (`--no-hud`) : une image du monde seul, sans prénom (page d'accueil, 0.5). */
  noHud: boolean;
  /** Règles CSS ajoutées avant la capture (`--css`, répétable) : fonds de maquette (0.8). */
  css: string[];
}

/** Une manette de chaque famille (symboles du HUD, C1b), en disposition standard. */
const PAD_IDS = {
  xbox: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)',
  playstation: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
  nintendo: 'USB Gamepad  (STANDARD GAMEPAD Vendor: 0079 Product: 0011)',
  generic: 'Manette générique (STANDARD GAMEPAD Vendor: 1234 Product: 5678)',
} as const;
type PadFamily = keyof typeof PAD_IDS;

/** Gros plan : pixels par pixel CSS, et marge autour de l'élément (fraction de sa taille). */
const ZOOM_SCALE = 4;
const ZOOM_MARGIN = 0.3;

function parseArgs(argv: readonly string[]): Options {
  const options: Options = {
    scene: null,
    gallery: false,
    site: false,
    touch: false,
    full: false,
    sky: null,
    lang: null,
    out: null,
    width: 960,
    height: 540,
    now: null,
    save: null,
    zoom: null,
    hudClass: null,
    hat: null,
    items: null,
    click: null,
    press: [],
    waitFor: null,
    print: [],
    pads: [],
    bindings: false,
    photo: false,
    album: false,
    menu: null,
    surprise: false,
    noHud: false,
    css: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = (): string => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${arg} : valeur manquante`);
      return v;
    };
    if (arg === '--scene') options.scene = value().replace(/^\?/, '');
    else if (arg === '--gallery') options.gallery = true;
    else if (arg === '--site') options.site = true;
    else if (arg === '--touch') options.touch = true;
    else if (arg === '--full') options.full = true;
    else if (arg === '--lang') options.lang = value();
    else if (arg === '--sky') {
      const sky = value();
      if (sky !== 'day' && sky !== 'night') throw new Error('--sky attend day ou night');
      options.sky = sky;
    } else if (arg === '--bindings') options.bindings = true;
    else if (arg === '--photo') options.photo = true;
    else if (arg === '--album') options.album = true;
    else if (arg === '--menu') {
      const view = MENU_VIEWS.find((v) => v === argv[i + 1]);
      if (!view) throw new Error(`--menu attend ${MENU_VIEWS.join(', ')}`);
      options.menu = view;
      i++;
    } else if (arg === '--surprise') options.surprise = true;
    else if (arg === '--no-hud') options.noHud = true;
    else if (arg === '--css') options.css.push(value());
    else if (arg === '--out') options.out = value();
    else if (arg === '--now') options.now = Number(value());
    else if (arg === '--save') options.save = value();
    else if (arg === '--zoom') options.zoom = value();
    else if (arg === '--hud-class') options.hudClass = value();
    else if (arg === '--hat') options.hat = value();
    else if (arg === '--items') options.items = value();
    else if (arg === '--press') options.press.push(value());
    else if (arg === '--wait-for') options.waitFor = value();
    else if (arg === '--print') options.print.push(...value().split(','));
    else if (arg === '--pad') {
      const family = value();
      if (!(family in PAD_IDS)) throw new Error(`--pad attend ${Object.keys(PAD_IDS).join(', ')}`);
      options.pads.push(family as PadFamily);
    } else if (arg === '--click') {
      const body = value();
      if (body !== 'moon' && body !== 'sun') throw new Error('--click attend moon ou sun');
      options.click = body;
    } else if (arg === '--size') {
      const m = /^(\d+)x(\d+)$/.exec(value());
      if (!m) throw new Error('--size attend LARGEURxHAUTEUR, par exemple 960x540');
      options.width = Number(m[1]);
      options.height = Number(m[2]);
    } else throw new Error(`option inconnue : ${arg}`);
  }
  if (options.scene === null && !options.gallery && !options.site) {
    throw new Error(
      'usage : capture --scene "<paramètres>" [--out <nom>] [--size 960x540] | --gallery | --site [--touch]',
    );
  }
  return options;
}

/** Page d'accueil (addendum 0.5) : polices chargées, la partie visible de la page. */
async function captureSite(page: Page, base: string, o: Options, file: string): Promise<void> {
  if (o.save !== null) {
    const json = readFileSync(o.save, 'utf8');
    await page.addInitScript((text) => localStorage.setItem('petit-train.save', text), json);
  }
  await page.goto(o.lang === null ? `${base}/` : `${base}/?lang=${o.lang}`);
  const site = page.getByTestId('site');
  await site.waitFor();
  if (o.sky !== null && (await site.getAttribute('data-sky')) !== o.sky) {
    await page.getByTestId('site-sky').click();
  }
  if (o.full) {
    // La page défile dans `.site` (fixe) : on la déplie pour la capturer en entier.
    await page.addStyleTag({
      content:
        'body { margin: 0 !important; } #game, #hud { display: none !important; } .site { position: static !important; }',
    });
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
    const images = [...document.querySelectorAll<HTMLImageElement>('.site img')];
    for (const img of images) img.loading = 'eager';
    await Promise.all(images.map((img) => img.decode().catch(() => undefined)));
  });
  await page.screenshot({ path: file, fullPage: o.full, animations: 'disabled' });
}

async function captureScene(page: Page, base: string, o: Options, file: string): Promise<void> {
  if (o.now !== null) await page.clock.setFixedTime(o.now);
  if (o.save !== null) {
    const json = readFileSync(o.save, 'utf8');
    await page.addInitScript((text) => localStorage.setItem('petit-train.save', text), json);
  }
  if (o.pads.length > 0) await installPads(page, o.pads);
  await page.goto(`${base}/?${o.scene ?? ''}`);
  await page.waitForFunction(() => window.__tchou?.ready === true, null, { timeout: 120_000 });
  await page.evaluate(() => document.fonts.ready);
  if (o.pads.length > 0) await claimPads(page, o.pads);
  if (o.click !== null) await clickBody(page, o.click);
  if (o.press.length > 0) await pressKeys(page, o.press);
  if (o.waitFor !== null) await page.locator(o.waitFor).waitFor({ timeout: 120_000 });
  if (o.hudClass !== null) await pinHudClass(page, o.hudClass);
  if (o.photo) await takePhoto(page, file.replace(/\.png$/, ''));
  if (o.bindings) await openMenuPanel(page, 'bindings');
  if (o.album) await openMenuPanel(page, 'photos');
  if (o.menu !== null) await openMenuPanel(page, o.menu);
  if (o.surprise) {
    // Une surprise forcée (`unlock=`) est déjà à l'écran quand le jeu est prêt ; elle vit d'une
    // animation CSS de 5 s (arrivée, rebond, départ) : on ne la fige pas (« à sa fin », elle
    // serait déjà repartie), et on capture sans attendre (sans GPU, une image prend 0,3 s).
    await hideOverlay(page);
    await page.waitForFunction(() => window.__tchou!.surprise() !== null, null, {
      timeout: 60_000,
    });
  }
  if (o.noHud) await page.addStyleTag({ content: '#hud { visibility: hidden !important; }' });
  for (const content of o.css) await page.addStyleTag({ content });
  await twoFrames(page);
  const animations = o.surprise ? 'allow' : 'disabled';
  await page.screenshot({ path: file, animations, scale: 'css' });
  if (o.zoom !== null) await captureZoom(page, o.zoom, file.replace(/\.png$/, '-zoom.png'));
  if (o.print.length > 0) {
    const s = await page.evaluate(() => window.__tchou!.state());
    console.log(JSON.stringify(Object.fromEntries(o.print.map((k) => [k, s[k] ?? null]))));
  }
}

/**
 * Classe ajoutée au HUD et tenue jusqu'à la capture : remise si le jeu l'enlève (l'icône d'une
 * vue, `--press KeyC --hud-class show-camera`, ne reste que 1,5 s en temps réel, soit moins
 * d'une ou deux images sans GPU).
 */
async function pinHudClass(page: Page, c: string): Promise<void> {
  await page.evaluate((name) => {
    const hud = document.querySelector('.hud');
    if (!hud) return;
    hud.classList.add(name);
    new MutationObserver(() => {
      if (!hud.classList.contains(name)) hud.classList.add(name);
    }).observe(hud, { attributes: true, attributeFilter: ['class'] });
  }, c);
}

/** Masque l'overlay de debug (touche ², une seule fois même si plusieurs options le demandent). */
async function hideOverlay(page: Page): Promise<void> {
  if (await page.getByTestId('debug-overlay').isVisible()) await page.keyboard.press('Backquote');
}

/** Manettes simulées (Gamepad API remplacée, comme les e2e), aux positions 0 et 1. */
async function installPads(page: Page, families: readonly PadFamily[]): Promise<void> {
  const ids = families.map((f) => PAD_IDS[f]);
  await page.addInitScript((list) => {
    const pads = list.map((id, index) => ({
      index,
      id,
      connected: true,
      mapping: 'standard',
      timestamp: 0,
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
      axes: [0, 0, 0, 0],
    }));
    (window as unknown as { __capturePads: typeof pads }).__capturePads = pads;
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [0, 1, 2, 3].map((i) => pads[i] ?? null),
    });
  }, ids);
}

/**
 * La 1re manette devient J1 (X, le sifflet : le train reste à l'arrêt, le gros symbole de départ
 * reste affiché ; B, à l'arrêt, passerait en marche arrière), la 2e le copilote (LB). Scène NON
 * figée (les entrées ne sont pas lues sous `freeze`). L'appui efface les rappels des boutons :
 * `--hud-class show-reminders` les remontre.
 */
async function claimPads(page: Page, families: readonly PadFamily[]): Promise<void> {
  await hideOverlay(page);
  const hold = (pad: number, button: number, down: boolean) =>
    page.evaluate(
      ([p, b, d]) => {
        const pads = (window as unknown as { __capturePads: { buttons: { pressed: boolean }[] }[] })
          .__capturePads;
        (pads[p]!.buttons[b] as { pressed: boolean }).pressed = d;
      },
      [pad, button, down] as const,
    );
  await hold(0, 2, true);
  await page.waitForSelector(`.hud[data-pad="${families[0]}"]`, { timeout: 60_000 });
  await hold(0, 2, false);
  if (families.length < 2) return;
  await hold(1, 4, true);
  await page.waitForSelector('.copilot-hud.open:not(.waiting)', { timeout: 60_000 });
  await hold(1, 4, false);
}

/**
 * Clic du copilote sur la Lune ou le Soleil, puis attente de sa réaction. La scène ne doit pas
 * être figée (le clic ne serait jamais lu) : `copilot=keyboard&timescale=0.1`, pour que le clin
 * d'œil (0,9 s) ou le rire (1,4 s) dure encore à la capture. L'overlay de debug est masqué.
 */
async function clickBody(page: Page, body: 'moon' | 'sun'): Promise<void> {
  const at = await page.evaluate((b) => window.__tchou!.screenTarget(b), body);
  if (!at)
    throw new Error(`--click : ${body} introuvable à l'écran (Lune la nuit, Soleil le jour)`);
  await page.keyboard.press('Backquote');
  const size = page.viewportSize()!;
  await page.mouse.click(((at.x + 1) / 2) * size.width, ((1 - at.y) / 2) * size.height);
  await page.waitForFunction((b) => window.__tchou!.touches.includes(b), body);
}

/**
 * Touches de J1, dans l'ordre (ex. KeyC : vue suivante, et son icône 1,5 s). Scène NON figée
 * (les entrées ne sont pas lues sous `freeze`) ; entre deux appuis, 0,7 s de temps simulé pour
 * passer la fenêtre anti-rafale (Y : 600 ms). L'overlay de debug est masqué.
 */
async function pressKeys(page: Page, codes: readonly string[]): Promise<void> {
  await hideOverlay(page);
  for (const [i, code] of codes.entries()) {
    if (i > 0) {
      const t0 = await page.evaluate(() => window.__tchou!.state().simSeconds ?? 0);
      await page.waitForFunction((t) => (window.__tchou!.state().simSeconds ?? 0) > t + 0.7, t0);
    }
    await page.keyboard.press(code);
  }
  // Y (KeyC) : l'appui n'est lu qu'à la prochaine image (lente sans GPU) ; on attend l'icône.
  if (codes.at(-1) === 'KeyC') await page.waitForSelector('.hud.show-camera');
}

/**
 * Photo-souvenir (addendum 0.2 §8) : le copilote appuie sur 9 (scène avec `copilot=keyboard`,
 * non figée) ; `<base>-vignette.png` pendant que la vignette est au milieu de l'écran, puis la
 * photo gardée, telle qu'on la télécharge : `<base>-photo.jpg`.
 */
async function takePhoto(page: Page, base: string): Promise<void> {
  await hideOverlay(page);
  await page.keyboard.press('Numpad9');
  await page.waitForFunction(() => window.__tchou!.photos().taken > 0, null, { timeout: 30_000 });
  // La vignette reste au milieu de 0,16 à 0,7 s (`photo-fly`) : animations laissées libres.
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${base}-vignette.png`, scale: 'css' });
  console.log(`${base}-vignette.png`);
  await page.waitForFunction(() => window.__tchou!.photos().stored > 0, null, { timeout: 30_000 });
  const jpeg = await page.evaluate(() => window.__tchou!.lastPhoto());
  if (jpeg === null) throw new Error('--photo : aucune photo gardée');
  writeFileSync(`${base}-photo.jpg`, Buffer.from(jpeg, 'base64'));
  console.log(`${base}-photo.jpg`);
}

/**
 * Menu parent (Ctrl+P, l'addition au clavier), puis un sous-panneau : « Touches… » (addendum 0.2
 * §7) ou « Photos… » (§8). Prévoir une fenêtre haute (`--size 1100x900`) : le panneau y tient.
 */
async function openMenuPanel(page: Page, panel: MenuView | 'bindings' | 'photos'): Promise<void> {
  await hideOverlay(page);
  await page.keyboard.press('Control+KeyP');
  await page.getByTestId('gate-question').waitFor();
  if (panel === 'gate') return;
  const term = async (id: string) => Number(await page.getByTestId(id).textContent());
  const answer = page.getByTestId('gate-answer');
  await answer.fill(String((await term('gate-a')) + (await term('gate-b'))));
  await answer.press('Enter');
  if (panel !== 'menu') await page.getByTestId(`parent-${panel}`).click();
  const shown = {
    menu: 'parent-menu',
    bindings: 'bindings-panel',
    photos: 'photo-album',
    album: 'parent-sticker-album',
  }[panel];
  await page.getByTestId(shown).waitFor();
  if (panel === 'photos') {
    await page.locator('.photo-card img, [data-testid="photo-empty"]').first().waitFor();
  }
  // Rien de choisi à la manette : pas de cadre bleu sur le premier « Changer ».
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  for (const el of await page.locator('.pad-focus').all()) {
    await el.evaluate((e) => e.classList.remove('pad-focus'));
  }
}

/** Gros plan d'un élément (carré centré sur lui, avec une marge), à la pleine résolution. */
async function captureZoom(page: Page, testId: string, file: string): Promise<void> {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`--zoom : élément ${testId} introuvable ou masqué`);
  const side = Math.max(box.width, box.height) * (1 + 2 * ZOOM_MARGIN);
  const x = Math.max(0, box.x + box.width / 2 - side / 2);
  const y = Math.max(0, box.y + box.height / 2 - side / 2);
  const clip = { x, y, width: side, height: side };
  await page.screenshot({ path: file, animations: 'disabled', scale: 'device', clip });
  console.log(file);
}

/** Galerie dans `<dir>/<--out ou gallery>/`, planche `<dir>/<--out ou index>.html`. */
async function captureGallery(page: Page, base: string, dir: string, o: Options): Promise<string> {
  const folder = o.out ?? 'gallery';
  const hat = o.hat === null ? '' : `&hat=${encodeURIComponent(o.hat)}`;
  await page.goto(`${base}/?scene=gallery${hat}`);
  await page.waitForFunction(() => window.__gallery !== undefined, null, { timeout: 120_000 });
  const all = await page.evaluate(() => ({
    items: [...window.__gallery!.items],
    shots: [...window.__gallery!.shots],
  }));
  const { shots } = all;
  const items = all.items.filter((item) => o.items === null || item.startsWith(o.items));
  if (items.length === 0) throw new Error(`--items ${o.items} : aucun modèle de ce nom`);
  mkdirSync(join(dir, folder), { recursive: true });
  for (const item of items) {
    for (const shot of shots) {
      await page.evaluate(([i, s]) => window.__gallery!.show(i!, s as never), [item, shot]);
      await twoFrames(page);
      await page.screenshot({ path: join(dir, folder, `${item}-${shot}.png`) });
    }
  }
  const rows = items
    .map(
      (item) =>
        `<tr><th>${item}</th>${shots
          .map(
            (s) =>
              `<td><a href="${folder}/${item}-${s}.png"><img src="${folder}/${item}-${s}.png" alt="${item} ${s}"></a></td>`,
          )
          .join('')}</tr>`,
    )
    .join('\n');
  const index = join(dir, `${o.out ?? 'index'}.html`);
  writeFileSync(
    index,
    `<!doctype html><meta charset="utf-8"><title>Galerie des modèles</title>
<style>body{font:14px sans-serif;margin:16px;background:#f4f4f4}table{border-collapse:collapse}
th,td{padding:4px;vertical-align:middle}th{text-align:left}img{width:240px;display:block}</style>
<h1>Galerie des modèles — ${new Date().toLocaleString('fr-FR')}</h1>
<table><tr><th></th>${shots.map((s) => `<th>${s}</th>`).join('')}</tr>
${rows}
</table>`,
  );
  console.log(`${items.length * shots.length} captures, planche-contact : ${index}`);
  return index;
}

const slug = (scene: string) =>
  scene
    .replace(/[^a-z0-9=&.-]/gi, '')
    .replace(/[=&]/g, '-')
    .slice(0, 80) || 'scene';

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const day = new Date().toLocaleDateString('sv-SE'); // AAAA-MM-JJ, date locale
  const dir = join('captures', day);
  mkdirSync(dir, { recursive: true });

  const size = {
    width: options.width,
    height: options.height,
    scale: options.zoom === null ? 1 : ZOOM_SCALE,
    touch: options.touch,
  };
  await withDevPage(size, async (page, base) => {
    if (options.site) {
      const file = join(dir, `${options.out ?? 'site'}.png`);
      await captureSite(page, base, options, file);
      console.log(file);
    }
    if (options.scene !== null) {
      const file = join(dir, `${options.out ?? slug(options.scene)}.png`);
      await captureScene(page, base, options, file);
      console.log(file);
    }
    if (options.gallery) await captureGallery(page, base, dir, options);
  });
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
