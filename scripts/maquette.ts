// Maquette HTML → PNG aux tailles des appareils (addendum 0.8 §0 : maquettes des jalons B et C).
//
//   npm run maquette -- <maquette.html> [--only <préfixe>]
//
// La page déclare ses vues dans `window.MAQUETTE_SHOTS` : `{ name, query, width, height }` ;
// chacune est rendue à sa taille (pixels CSS, écran tactile émulé), avec `?<query>`, dans
// `captures/<date>/maquette-<name>.png`. `--only` : seulement les vues dont le nom commence ainsi.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

interface Shot {
  readonly name: string;
  readonly query: string;
  readonly width: number;
  readonly height: number;
}

const args = process.argv.slice(2);
const flag = (name: string): string | null => {
  const i = args.indexOf(name);
  return i >= 0 ? (args[i + 1] ?? null) : null;
};
const [file] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!file) {
  console.error('usage : npm run maquette -- <maquette.html> [--only <préfixe>]');
  process.exit(1);
}
const only = flag('--only') ?? '';
const url = pathToFileURL(resolve(file)).href;
const day = new Date().toISOString().slice(0, 10);
const outDir = join('captures', day);
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
try {
  const probe = await browser.newPage();
  await probe.goto(url);
  const shots = (await probe.evaluate(
    () => (window as unknown as { MAQUETTE_SHOTS?: Shot[] }).MAQUETTE_SHOTS ?? [],
  )) as Shot[];
  await probe.close();
  if (shots.length === 0) throw new Error('la page ne déclare aucune vue (MAQUETTE_SHOTS)');
  for (const shot of shots.filter((s) => s.name.startsWith(only))) {
    const context = await browser.newContext({
      viewport: { width: shot.width, height: shot.height },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    await page.goto(`${url}?${shot.query}`);
    await page.evaluate(() => document.fonts.ready);
    const out = join(outDir, `maquette-${shot.name}.png`);
    await page.screenshot({ path: out, animations: 'disabled' });
    console.log(out);
    await context.close();
  }
} finally {
  await browser.close();
}
