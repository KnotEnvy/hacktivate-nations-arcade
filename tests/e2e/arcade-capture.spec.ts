import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

// The whole arcade, one look: every registered game driven by the same scripted
// inputs, plus the shell at desktop and phone sizes. Frames are for people to
// judge, so nothing here asserts pixels and it is not part of the CI gate.
//
// Run:  npx playwright test arcade-capture --project=chromium
//       CAPTURE_GAMES=space,block CAPTURE_OUT=.captures/after npx playwright test ...

const OUT = path.resolve(process.cwd(), process.env.CAPTURE_OUT ?? '.captures/arcade');
const ONLY = (process.env.CAPTURE_GAMES ?? '').split(',').map(s => s.trim()).filter(Boolean);
const wanted = (id: string) => ONLY.length === 0 || ONLY.includes(id);

// Whatever is registered, so a new game is captured without editing a list.
const registry = fs
  .readFileSync(path.resolve(process.cwd(), 'src/games/registry.ts'), 'utf8')
  .replace(/^\s*\/\/.*$/gm, '');
const GAMES = [...registry.matchAll(/registerGame\('([a-z0-9-]+)'/g)].map(match => match[1]);

// Playwright's default caret hiding edits inputs; done before React hydrates,
// that shows up as a hydration error (Next's "1 Issue" badge).
const UNTOUCHED = { caret: 'initial' } as const;

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
};

for (const id of GAMES.filter(wanted)) {
  test(`frames: ${id}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    const dir = path.join(OUT, id);
    fs.mkdirSync(dir, { recursive: true });
    await page.goto(`/dev/game?game=${id}&seed=1337`);
    await page.waitForFunction(() => window.__gc?.ready === true);
    const canvas = page.locator('[data-testid="game-capture-canvas"]');
    const shot = (name: string) => canvas.screenshot({ path: path.join(dir, `${name}.png`), ...UNTOUCHED });

    await page.evaluate(() => (window as any).__gc.step(45)); // eslint-disable-line @typescript-eslint/no-explicit-any
    await shot('1-open');
    for (const [name, rounds] of [['2-early', 3], ['3-later', 10]] as const) {
      await page.evaluate(n => {
        const gc = (window as any).__gc; // eslint-disable-line @typescript-eslint/no-explicit-any
        for (let i = 0; i < n; i++) {
          gc.press('Space', 4);
          gc.press('Enter', 4);
          gc.click(400, 300, 0, 4);
          gc.press(i % 2 ? 'ArrowLeft' : 'ArrowRight', 18);
          gc.press('ArrowUp', 12);
          gc.step(30);
        }
      }, rounds);
      await shot(name);
    }
    expect(errors).toEqual([]);
  });
}

const SIZES = [
  ['desktop', { viewport: { width: 1440, height: 900 } }],
  ['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }],
  ['landscape', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }],
] as const;

if (wanted('shell')) {
  const dir = path.join(OUT, 'shell');

  for (const [size, options] of SIZES) {
    test(`shell: ${size}`, async ({ browser, baseURL }) => {
      fs.mkdirSync(dir, { recursive: true });
      const context = await browser.newContext({ ...options, baseURL });
      const page = await context.newPage();
      const errors = collectErrors(page);
      const shot = (name: string, fullPage = false) =>
        page.screenshot({ path: path.join(dir, `${size}-${name}.png`), fullPage, ...UNTOUCHED });

      await page.goto('/dev/hub-preview');
      await expect(page.getByTestId('game-library')).toBeVisible();
      await page.waitForLoadState('networkidle');
      await shot('hub', true);
      await page.getByRole('button', { name: 'Sign-in gate' }).click();
      await shot('gate');

      await page.goto('/dev/play?game=snake&music=0');
      const shell = page.getByTestId('game-shell');
      await expect(shell).toHaveAttribute('data-run-state', 'ready');
      await shot('ready');
      await page.getByRole('button', { name: 'Start run' }).click();
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(900);
      await shot('playing');
      await page.keyboard.press('Escape');
      await expect(shell).toHaveAttribute('data-run-state', 'paused');
      await shot('paused');
      await page.getByRole('button', { name: 'End run' }).click();
      await expect(page.getByTestId('run-results')).toBeVisible();
      await page.waitForTimeout(1200);
      await shot('results');

      expect(errors).toEqual([]);
      await context.close();
    });
  }
}
