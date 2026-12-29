import { expect, test } from '@playwright/test';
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

const GAMES = [
  'runner', 'snake', 'minesweeper', 'breakout', 'memory', 'tapdodge',
  'puzzle', 'color-drop', 'tower-builder', 'mini-golf', 'bubble',
  'space', 'asteroids', 'frog-hop', 'bowling', 'speed-racer',
  'platform-adventure', 'dungeon-crawl',
];

for (const id of GAMES.filter(wanted)) {
  test(`frames: ${id}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    const dir = path.join(OUT, id);
    fs.mkdirSync(dir, { recursive: true });
    await page.goto(`/dev/game?game=${id}&seed=1337`);
    await page.waitForFunction(() => window.__gc?.ready === true);
    const canvas = page.locator('[data-testid="game-capture-canvas"]');
    const shot = (name: string) => canvas.screenshot({ path: path.join(dir, `${name}.png`) });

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

if (wanted('shell')) {
  for (const [size, viewport] of [
    ['desktop', { width: 1440, height: 900 }],
    ['phone', { width: 390, height: 844 }],
  ] as const) {
    test(`shell: ${size}`, async ({ page }) => {
      const dir = path.join(OUT, 'shell');
      fs.mkdirSync(dir, { recursive: true });
      await page.setViewportSize(viewport);
      await page.goto('/dev/hub-preview');
      await expect(page.getByTestId('game-library')).toBeVisible();
      await page.screenshot({ path: path.join(dir, `${size}-hub.png`), fullPage: true });
      await page.getByRole('button', { name: 'Run shell' }).click();
      await expect(page.getByTestId('game-shell')).toBeVisible();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(dir, `${size}-run.png`) });
      await page.getByRole('button', { name: 'Sign-in gate' }).click();
      await page.screenshot({ path: path.join(dir, `${size}-gate.png`) });
    });
  }
}
