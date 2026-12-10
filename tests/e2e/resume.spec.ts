import { expect, test, type Page } from '@playwright/test';
import { openGame, simSeconds, waitSim, watchErrors } from './support';

/**
 * Retour dans le jeu (addendum 0.8 D) : écran verrouillé, appel, appli mise de côté. Le
 * navigateur peut reprendre le contexte WebGL ; il le rend en général au retour (Three.js le
 * réinitialise), sinon la page se recharge sur le jeu.
 */
const QUERY = 'seed=7&nodepot&quality=0&autodrive';

/** Perd le contexte WebGL du jeu, comme un appareil qui manque de mémoire en arrière-plan. */
const loseContext = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
    const ext = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    (window as unknown as { __lose: WEBGL_lose_context }).__lose = ext;
    ext.loseContext();
  });

const isLost = (page: Page) =>
  page.evaluate(() =>
    document.querySelector<HTMLCanvasElement>('#game')!.getContext('webgl2')!.isContextLost(),
  );

test('contexte perdu puis rendu : l’image revient et le jeu avance, sans erreur', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await openGame(page, QUERY);
  await waitSim(page, 1);
  expect(await page.evaluate(() => window.__tchou!.sampleDistinctColors())).toBeGreaterThan(4);

  await loseContext(page);
  await expect.poll(() => isLost(page)).toBe(true);
  await page.evaluate(() =>
    (window as unknown as { __lose: WEBGL_lose_context }).__lose.restoreContext(),
  );
  await expect.poll(() => isLost(page)).toBe(false);

  await waitSim(page, 1);
  expect(await page.evaluate(() => window.__tchou!.sampleDistinctColors())).toBeGreaterThan(4);
  expect(await simSeconds(page)).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('contexte jamais rendu : la page se recharge sur le jeu', async ({ page }) => {
  await openGame(page, QUERY);
  await page.evaluate(() => ((window as unknown as { __avant: boolean }).__avant = true));
  await loseContext(page);
  await page.waitForFunction(
    () => !(window as unknown as { __avant?: boolean }).__avant && window.__tchou?.ready === true,
    undefined,
    { timeout: 30_000 },
  );
  expect(page.url()).toContain('seed=7');
  expect(await isLost(page)).toBe(false);
});
