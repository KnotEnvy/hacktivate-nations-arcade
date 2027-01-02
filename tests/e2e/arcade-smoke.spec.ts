import { expect, test } from '@playwright/test';

test.describe('Arcade browser smoke', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('hacktivate-onboarding-shown', 'true');
    });
  });

  test('home route boots to the current signed-in access boundary', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByTestId('arcade-root')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('arcade-hub')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /Hacktivate Nations Arcade/i })
    ).toBeVisible();

    const signInGate = page.getByRole('heading', { name: /games in your browser/i });
    const authUnavailable = page.getByRole('heading', {
      name: /Signing in is not available/i,
    });

    await expect(signInGate.or(authUnavailable)).toBeVisible();
    await expect(page.getByTestId('gate-guest').first()).toBeVisible();
  });

  test('a guest is choosing a game after one press, with nothing sent anywhere', async ({
    page,
  }) => {
    const sent: string[] = [];
    page.on('request', request => {
      if (/\/api\/|supabase|\/rest\/v1|\/auth\/v1/.test(request.url())) sent.push(request.url());
    });
    await page.goto('/');

    await page.getByTestId('gate-guest').first().click({ timeout: 20_000 });

    await expect(page.getByTestId('first-game-chooser')).toBeVisible();
    await expect(page.getByText(/this browser/i).first()).toBeVisible();
    expect(sent).toEqual([]);
  });

  test('a game pressed on the front page is playing after that one press', async ({ page }) => {
    const sent: string[] = [];
    page.on('request', request => {
      if (/\/api\/|supabase|\/rest\/v1|\/auth\/v1/.test(request.url())) sent.push(request.url());
    });
    await page.goto('/');
    const pick = page.getByTestId('stage-play-snake');
    await expect(pick.or(page.getByTestId('gate-guest').first()).first()).toBeVisible({
      timeout: 20_000,
    });
    // Without accounts set up there is no front stage to press.
    if (!(await pick.isVisible())) return;

    await pick.click();
    await expect(page.getByTestId('game-shell')).toBeVisible({ timeout: 20_000 });
    expect(sent).toEqual([]);
  });

  test('sign-in modal opens when auth is configured', async ({ page }) => {
    await page.goto('/');

    const openSignIn = page.getByTestId('gate-sign-in').first();
    const authUnavailable = page.getByRole('heading', {
      name: /Signing in is not available/i,
    });

    await expect(openSignIn.or(authUnavailable)).toBeVisible({ timeout: 20_000 });

    if (await authUnavailable.isVisible().catch(() => false)) {
      return;
    }

    await openSignIn.click();
    // A browser that has never had an account starts on sign-up.
    await expect(
      page.getByRole('heading', { name: /Create your arcade account/i })
    ).toBeVisible();
    await expect(page.getByLabel(/Email/i)).toBeVisible();
    await expect(page.getByLabel(/Password/i)).toBeVisible();
  });

  test('instructions page remains available without an authenticated session', async ({ page }) => {
    await page.goto('/instructions');

    await expect(page.getByRole('heading', { name: 'How to Play' })).toBeVisible();
    await expect(page.getByText(/Play games to earn/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /Back to Arcade/i })).toHaveAttribute('href', '/');
  });
});
