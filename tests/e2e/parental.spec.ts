import { expect, test, type Page } from '@playwright/test';
import { voice, waitSim, watchErrors } from './support';

/**
 * Minutage absolu et verrou (addendum 0.1.1 §P2, §P3), sur l'horloge de la page
 * (`page.clock`) : la session commence au premier A, compte le temps passé au dépôt, survit au
 * F5 ; après la fin, le jeu reste verrouillé, même rechargé.
 */
const MIN = 60_000;
/** 9 novembre 2026, 17 h. */
const T0 = new Date(2026, 10, 9, 17, 0).getTime();

interface Running {
  state: 'running';
  startedAt: number;
  endsAt: number;
}

/** Minuteur de 10 min dans la sauvegarde, une seule fois (un F5 garde ce que le jeu a écrit). */
async function start(page: Page, query = 'nodepot'): Promise<void> {
  await page.clock.install({ time: T0 });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('petit-train.save', JSON.stringify({ settings: { sessionMinutes: 10 } }));
  });
  await open(page, query);
}

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/?debug&seed=5&quality=0&timescale=4&${query}`);
  await page.waitForFunction(() => window.__tchou?.ready === true);
}

/** La session écrite dans la sauvegarde (aucune tant que le jeu n'y a rien écrit). */
const record = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem('petit-train.save') ?? '{}').session ?? { state: 'idle' },
  );
const phase = (page: Page) => page.evaluate(() => window.__tchou!.session());
const sessionState = (page: Page) => page.evaluate(() => window.__tchou!.sessionState());
const pageNow = (page: Page) => page.evaluate(() => Date.now());

/** Premier A : la session de 10 min commence ; renvoie son enregistrement. */
async function firstA(page: Page): Promise<Running> {
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await record(page)).state).toBe('running');
  const r = (await record(page)) as Running;
  expect(r.endsAt - r.startedAt).toBe(10 * MIN);
  return r;
}

/** Avance l'horloge de la page jusqu'à `at` (ms absolues). */
async function jumpTo(page: Page, at: number): Promise<void> {
  await page.clock.fastForward(Math.max(0, at - (await pageNow(page))));
}

/** Juste avant l'échéance, la partie continue ; juste après, le train est fatigué. */
async function expectEndAt(page: Page, endsAt: number): Promise<void> {
  await jumpTo(page, endsAt - 5_000);
  await waitSim(page, 0.5);
  expect(await phase(page)).toBe('playing');
  expect(await voice(page)).toContain('almostDone');
  expect(await voice(page)).not.toContain('tired');
  await jumpTo(page, endsAt + 1_000);
  await expect.poll(() => phase(page)).toBe('homeward');
  expect(await voice(page)).toContain('tired');
}

test('une session de 10 min qui passe 3 min au dépôt finit à T + 10 min', async ({ page }) => {
  test.setTimeout(110_000);
  const errors = watchErrors(page);
  await start(page);
  // Avant le premier A, rien ne compte (même 5 minutes).
  await page.clock.fastForward(5 * MIN);
  expect((await record(page)).state).toBe('idle');
  const r = await firstA(page);
  await page.keyboard.press('Enter');
  await expect.poll(() => sessionState(page), { timeout: 20_000 }).toBe('DEPOT');
  await page.clock.fastForward(3 * MIN);
  expect(await record(page)).toEqual(r);
  // Au dépôt, Entrée (Menu) ouvre l'album : on repart avec C (Y).
  await page.keyboard.press('KeyC');
  await expect.poll(() => sessionState(page), { timeout: 20_000 }).toBe('PLAYING');
  await expectEndAt(page, r.endsAt);
  expect(errors).toEqual([]);
});

test('F5 à T + 4 min : la session finit toujours à T + 10 min', async ({ page }) => {
  test.setTimeout(110_000);
  const errors = watchErrors(page);
  await start(page);
  const r = await firstA(page);
  await jumpTo(page, r.startedAt + 4 * MIN);
  await page.reload();
  await page.waitForFunction(() => window.__tchou?.ready === true);
  expect(await record(page)).toEqual(r);
  expect(await sessionState(page)).toBe('PLAYING');
  await expectEndAt(page, r.endsAt);
  expect(errors).toEqual([]);
});

test('après la fin, F5 puis A : toujours LOCKED, et « Appelle un adulte ! »', async ({ page }) => {
  test.setTimeout(110_000);
  const errors = watchErrors(page);
  // Sans `nodepot` : rechargé verrouillé, on ne voit pas le dépôt mais la remise du soir.
  await start(page, '');
  // Au dépôt (écran titre), A choisit la loco : c'est aussi le premier A de la session.
  const r = await firstA(page);
  await jumpTo(page, r.endsAt + 30_000);
  await page.reload();
  await page.waitForFunction(() => window.__tchou?.ready === true);
  expect(await record(page)).toEqual({ state: 'locked', since: r.endsAt });
  expect(await sessionState(page)).toBe('LOCKED');
  expect(await page.evaluate(() => window.__tchou!.screen())).toBe('world');
  await expect(page.locator('.session-hud.locked')).toHaveCount(1);
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => voice(page)).toContain('callAdult');
  // Au plus une fois toutes les 5 s : un deuxième appui tout de suite ne la répète pas.
  await waitSim(page, 1);
  await page.keyboard.press('Space');
  await waitSim(page, 1);
  expect((await voice(page)).filter((k) => k === 'callAdult')).toHaveLength(1);
  expect(await sessionState(page)).toBe('LOCKED');
  expect(errors).toEqual([]);
});
