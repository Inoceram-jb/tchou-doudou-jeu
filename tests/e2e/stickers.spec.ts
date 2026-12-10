import { expect, test, type Page } from '@playwright/test';
import { AGENT_KINDS } from '../../src/life/agentKinds';
import { STICKERS } from '../../src/stickers/catalog';
import { openGame, state, voice, waitSim, watchErrors } from './support';

/**
 * Autocollants (addendum 0.3 §6, jalon C) : gagnés à la première rencontre, annoncés par une
 * notification brève dans le coin, gardés pour toujours ; `?stickers=` ne touche pas à la
 * sauvegarde.
 */
const stickers = (page: Page) => page.evaluate(() => window.__tchou!.stickers());
const toast = (page: Page) => page.evaluate(() => window.__tchou!.stickerToast());
const savedStickers = (page: Page) =>
  page.evaluate(() => {
    const raw = localStorage.getItem('petit-train.save');
    return raw
      ? ((JSON.parse(raw) as { progress: { stickers: string[] } }).progress.stickers ?? [])
      : [];
  });
const friendsOf = (ids: readonly string[]) =>
  ids.filter((id) => (AGENT_KINDS as readonly string[]).includes(id));

const SCENE = 'seed=11&nodepot&quality=0&biome=countryside&time=100&timescale=4';

test('siffler près des animaux : autocollant gagné, notification vue, toujours là après F5', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openGame(page, SCENE);
  // Le biome de départ se gagne tout de suite (la campagne).
  await expect.poll(() => stickers(page)).toContain('countryside');
  await expect.poll(async () => (await state(page)).agents!).toBeGreaterThan(0);
  await page.keyboard.press('Space');
  await expect
    .poll(async () => (await state(page)).reactions!, { timeout: 20_000 })
    .toBeGreaterThan(0);
  const friends = friendsOf(await stickers(page));
  expect(friends.length).toBeGreaterThan(0);

  // La notification : un autocollant à la fois, dans le coin, puis plus rien.
  const first = friends[0]!;
  await expect.poll(() => toast(page), { timeout: 30_000 }).toBe(first);
  await expect(page.getByTestId('sticker-toast')).toHaveAttribute('data-sticker', first);
  await expect.poll(() => toast(page), { timeout: 10_000 }).toBeNull();
  await expect(page.getByTestId('sticker-toast')).toBeHidden();
  expect(await voice(page)).toContain('stickerNew');

  // F5 : la sauvegarde les garde, et ils ne sont pas annoncés de nouveau.
  const earned = await stickers(page);
  await page.reload();
  await page.waitForFunction(() => window.__tchou?.ready === true);
  expect(await stickers(page)).toEqual(earned);
  await waitSim(page, 6);
  expect(await toast(page)).toBeNull();
  expect(errors).toEqual([]);
});

test('?stickers=all : tous pour la partie, aucune notification, sauvegarde inchangée', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await openGame(page, `${SCENE}&stickers=all`);
  expect(await stickers(page)).toHaveLength(STICKERS.length);
  await waitSim(page, 8);
  expect(await toast(page)).toBeNull();
  expect(await voice(page)).not.toContain('stickerNew');
  expect(await savedStickers(page)).toEqual([]);
  expect(errors).toEqual([]);
});
