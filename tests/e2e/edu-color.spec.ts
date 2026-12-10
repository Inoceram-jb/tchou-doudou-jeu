import { expect, test, type Page } from '@playwright/test';
import { openGame, state, voice, watchErrors } from './support';

/**
 * Défi « Où est… ? » (retour de test sur B1) : une maison neuve se pose tout près de la voie,
 * repeinte, même en ville ; la voix dit « la maison », la fête vient au passage, puis le défi
 * se range.
 */
const open = (page: Page, query: string) =>
  openGame(page, `seed=7&quality=0&nodepot&autodrive&timescale=4&edu=color&${query}`);

const asked = async (page: Page): Promise<string | undefined> =>
  (await voice(page)).find((k) => k.startsWith('whereIs_'));

for (const biome of ['city', 'countryside']) {
  test(`${biome} : une maison à chercher, la fête au passage, puis le défi se range`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await open(page, `biome=${biome}`);
    await expect.poll(() => asked(page), { timeout: 60_000 }).toBeDefined();
    expect(await asked(page)).toMatch(/^whereIs_house_(red|blue|yellow|green|orange|purple)$/);
    // La maison est une instance du décor.
    expect((await state(page)).colorTarget).toBeGreaterThanOrEqual(0);
    // Passé devant (sans siffler) : la fête, au même nom ; puis le défi se range.
    await expect
      .poll(async () => (await voice(page)).some((k) => k.startsWith('foundIt_house_')), {
        timeout: 90_000,
      })
      .toBe(true);
    await expect.poll(async () => (await state(page)).colorTarget, { timeout: 60_000 }).toBe(-1);
    expect(errors).toEqual([]);
  });
}
