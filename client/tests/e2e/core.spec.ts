import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const SCREENSHOT_DIR = process.env.PW_SCREENSHOT_DIR ?? '';

async function maybeCapture(
  page: import('@playwright/test').Page,
  name: string,
  fullPage = false,
): Promise<void> {
  if (!SCREENSHOT_DIR) return;
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.evaluate(async () => {
    await Promise.all(
      Array.from(document.images).map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((res) => {
              img.addEventListener('load', () => res(), { once: true });
              img.addEventListener('error', () => res(), { once: true });
            }),
      ),
    );
  });
  await page.screenshot({ path: `${SCREENSHOT_DIR}/${name}.png`, fullPage });
}

test.describe('RentWise AI Commercial E2E, Security CSP & Accessibility Journeys', () => {
  test('home, explore, detail, compare, dark mode, zero prohibited words, CSP clean, mobile, and WCAG AA', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    await page.addInitScript(() => {
      (window as unknown as { __cspViolations: string[] }).__cspViolations = [];
      window.addEventListener('securitypolicyviolation', (ev) => {
        (window as unknown as { __cspViolations: string[] }).__cspViolations.push(
          `${ev.violatedDirective}:${ev.blockedURI}`,
        );
      });
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('401 (Unauthorized)')) {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Find your next home in Dhaka.' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /View Details/i }).first()).toBeVisible();
    await maybeCapture(page, 'desktop-home', true);

    const homeText = await page.evaluate(() => document.body.innerText);
    expect(homeText).not.toMatch(/\b(demo|synthetic)\b/i);

    const homeAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze();
    expect(homeAxe.violations).toEqual([]);

    // Navigate to Explore via quick search
    await page.getByLabel('Neighborhood', { exact: true }).selectOption('Dhanmondi');
    await page.getByRole('button', { name: 'Find Homes' }).click();
    await expect(page).toHaveURL(/\/properties\?neighborhood=Dhanmondi/);
    await expect(page.getByRole('heading', { name: 'Homes in Dhaka' })).toBeVisible();
    await expect(page.getByRole('link', { name: /View Details/i }).first()).toBeVisible();
    await maybeCapture(page, 'desktop-explore', false);

    const exploreAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze();
    expect(exploreAxe.violations).toEqual([]);

    // Inspect first property detail page
    await page.getByRole('link', { name: /View Details/i }).first().click();
    await expect(page).toHaveURL(/\/properties\//);
    await expect(page.getByRole('heading', { name: 'Monthly and move-in costs' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Approved Resident Reviews' })).toBeVisible();
    await expect(page.getByText('Loading resident reviews...')).toBeHidden({ timeout: 15_000 });
    await maybeCapture(page, 'desktop-detail', true);

    const detailText = await page.evaluate(() => document.body.innerText);
    expect(detailText).not.toMatch(/\b(demo|synthetic)\b/i);

    const detailAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze();
    expect(detailAxe.violations).toEqual([]);

    // Return to Explore and select 2 properties to compare
    await page.goto('/properties?neighborhood=Dhanmondi');
    const compareButtons = page.getByRole('button', { name: /^Compare$/ });
    await compareButtons.nth(0).click();
    await page.getByRole('button', { name: /^Compare$/ }).first().click();
    await page.getByRole('link', { name: 'Open Comparison' }).click();
    await expect(page).toHaveURL(/\/compare/);
    await expect(page.getByRole('table')).toBeVisible();
    await maybeCapture(page, 'desktop-compare', true);

    const compareText = await page.evaluate(() => document.body.innerText);
    expect(compareText).not.toMatch(/\b(demo|synthetic)\b/i);

    // Toggle dark mode & verify WCAG AA in dark theme too
    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    const darkCompareAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze();
    expect(darkCompareAxe.violations).toEqual([]);

    // Switch back to light before mobile capture
    await page.getByRole('button', { name: /Switch to light mode/i }).click();

    await page.setViewportSize({ width: 320, height: 812 });
    await page.goto('/properties');
    await expect(page.getByRole('article').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.goto('/');
    await expect(page.getByRole('article').first()).toBeVisible();
    for (const width of [768, 375]) {
      await page.setViewportSize({ width, height: 812 });
      await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await maybeCapture(page, 'mobile-home', false);

    const cspViolations = await page.evaluate(
      () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
    );
    expect(cspViolations).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('register, save favorites, AI chat streaming + recommended cards, mobile chat, and logout', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('401 (Unauthorized)')) {
        consoleErrors.push(msg.text());
      }
    });

    const email = `e2e_${Date.now()}@example.com`;
    await page.goto('/register');
    await page.getByLabel('Display name').fill('E2E Commercial Tester');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password (minimum 12 characters)').fill('PlaywrightStrongPass2026!');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page).toHaveURL(/\/account/);

    // Save first available property from Explore and wait for persisted state
    await page.goto('/properties');
    const saveBtn = page.getByRole('button', { name: /^Save /i }).first();
    await saveBtn.click();
    await expect(page.getByRole('button', { name: /^Remove .* from saved/i }).first()).toBeVisible({
      timeout: 15_000,
    });

    await page.goto('/saved');
    await expect(page.getByRole('link', { name: /View Details/i }).first()).toBeVisible({
      timeout: 15_000,
    });

    // AI Advisor SSE streaming & rich property cards
    await page.setViewportSize({ width: 1280, height: 960 });
    await page.goto('/chat');
    await page
      .getByLabel(/Ask RentWise AI/i)
      .fill('Find 2 bedroom homes in Dhanmondi under BDT 35000 with a lift');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText('Response complete.')).toBeVisible({ timeout: 55_000 });
    await expect(page.getByRole('link', { name: 'View Property Breakdown' }).first()).toBeVisible({
      timeout: 20_000,
    });
    await maybeCapture(page, 'desktop-chat', false);

    const chatText = await page.evaluate(() => document.body.innerText);
    expect(chatText).not.toMatch(/\b(demo|synthetic)\b/i);

    const chatAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze();
    expect(chatAxe.violations).toEqual([]);

    // Mobile chat viewport check
    await page.setViewportSize({ width: 375, height: 812 });
    const hasChatOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasChatOverflow).toBe(false);
    await maybeCapture(page, 'mobile-chat', false);

    // Sign out cleanly
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('link', { name: 'Sign in' }).first()).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });
});
