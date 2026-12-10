import { expect, test } from '@playwright/test';
import { openGame, simSeconds, voice, watchErrors } from './support';

/**
 * Addendum 0.8.1 A2 : au butoir, le boing d'abord, puis « On repart en avant ? » environ 1 s
 * plus tard (temps simulé). Les deux instants sont relevés dans la page à chaque image
 * (`polling: 'raf'`), avec au plus une image (5 pas, 83 ms) de retard : `toBeVisible` et
 * `expect.poll` interrogent jusqu'à 1 s d'écart, et sans GPU, jusqu'à 0,8 s de jeu passe entre
 * deux relevés (gate:full de la 0.8.1 R : délai lu 0,57 s au lieu de 1 s).
 */
test('butoir en marche arrière : le boing, puis la voix 1 s plus tard', async ({ page }) => {
  const errors = watchErrors(page);
  await openGame(page, 'quality=0&nodepot&seed=7');
  await page.keyboard.press('ArrowDown'); // à l'arrêt, B : on recule
  const raf = { polling: 'raf', timeout: 60_000 } as const;
  const hit = await page.waitForFunction(
    () =>
      document.querySelector('.hud-button-a.hint')?.checkVisibility() &&
      window.__tchou!.state().simSeconds,
    undefined,
    raf,
  );
  const hitSeconds = (await hit.jsonValue()) as number;
  expect(await voice(page)).not.toContain('backForward');
  const said = await page.waitForFunction(
    () => window.__tchou!.voice.includes('backForward') && window.__tchou!.state().simSeconds,
    undefined,
    raf,
  );
  const voiceSeconds = (await said.jsonValue()) as number;
  expect(voiceSeconds - hitSeconds).toBeGreaterThan(0.8);
  expect(voiceSeconds - hitSeconds).toBeLessThan(1.2);
  expect(errors).toEqual([]);
});

test('butoir : si l’enfant repart tout de suite, la voix ne part pas', async ({ page }) => {
  const errors = watchErrors(page);
  await openGame(page, 'quality=0&nodepot&seed=7');
  await page.keyboard.press('ArrowDown');
  const hint = page.locator('.hud-button-a.hint');
  await expect(hint).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press('ArrowUp'); // A : on repart
  await expect(hint).toBeHidden();
  const from = await simSeconds(page);
  await expect.poll(() => simSeconds(page), { timeout: 30_000 }).toBeGreaterThan(from + 2);
  expect(await voice(page)).not.toContain('backForward');
  expect(errors).toEqual([]);
});
