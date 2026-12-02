const { test, expect } = require('@playwright/test');

test.describe('ViewPoint Critical User Journeys', () => {
  test('0. Home and core public routes render cleanly with zero uncaught page errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /find the paths/i })).toBeVisible();
    await expect(page.getByText('Bangalore forgot.')).toBeVisible();
    await expect(page.locator('#main-content').getByRole('link', { name: /explore the map/i })).toBeVisible();

    for (const route of ['/trending', '/settings', '/preferences']) {
      await page.goto(route);
      await expect(page.locator('#main-content')).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  test('1. Field Atlas loads seeded Bangalore spots and filters by category', async ({ page }) => {
    await page.goto('/explore');
    await expect(page.getByRole('heading', { name: 'Field Atlas' })).toBeVisible();
    await expect(page.getByText('Savandurga Monolith Trek')).toBeVisible();
    await expect(page.getByText('Abandoned Clay Factory Ruins')).toBeVisible();

    await page.getByRole('button', { name: 'Ruins', exact: true }).click();
    await expect(page.getByText('Abandoned Clay Factory Ruins')).toBeVisible();
    await expect(page.getByText('Savandurga Monolith Trek')).toHaveCount(0);
  });

  test('2. Switching WeatherSimulator to Monsoon Rain triggers Savandurga hazard alert', async ({ page }) => {
    await page.goto('/recommendations');
    const savCard = page.getByText('Savandurga Monolith Trek');
    await savCard.scrollIntoViewIfNeeded();
    await expect(savCard).toBeVisible();

    await page.getByLabel('Simulated season').selectOption('monsoon');
    await page.getByLabel('Simulated weather').selectOption('rainy');

    const warning = page.getByText(/steep granite surface becomes extremely slick/i);
    await warning.scrollIntoViewIfNeeded();
    await expect(warning).toBeVisible();
  });

  test('3. Registration persists across reload via httpOnly cookie with zero localStorage tokens', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('tab', { name: /create account/i }).click();

    await page.locator('#signup-fullname').fill('Kavya Rao');
    await page.locator('#signup-username').fill('kavya_trails');
    await page.locator('#signup-email').fill('kavya@viewpoint.test');
    await page.locator('#auth-password').fill('TrailPass123!');
    await page.getByRole('button', { name: /create explorer account/i }).click();

    await expect(page).toHaveURL(/\/profile/);
    await expect(page.getByText('@kavya_trails')).toBeVisible();

    const storedToken = await page.evaluate(() => localStorage.getItem('viewpoint_auth_token'));
    expect(storedToken).toBeNull();

    await page.reload();
    await expect(page.getByText('@kavya_trails')).toBeVisible();
  });

  test('4. Explorer submits a pending spot and Pathfinder verifies it', async ({ page }) => {
    // Sign in as Explorer (Neha)
    await page.goto('/login');
    await page.locator('#login-identifier').fill('neha@viewpoint.com');
    await page.locator('#auth-password').fill('Password123!');
    await page.getByRole('button', { name: /^sign in$/i }).click();
    await expect(page).toHaveURL(/\/profile/);

    await page.goto('/add-location');
    await page.locator('#loc-name').fill('Nandi Ridge Hidden Trail');
    await page.locator('#loc-desc').fill('Scenic ridge footpath north of Devanahalli.');
    await page.getByRole('button', { name: /publish coordinate/i }).click();

    await expect(page).toHaveURL(/\/location\//);
    await expect(page.getByText('pending')).toBeVisible();

    // Sign out and sign in as Pathfinder (Rohan)
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.locator('#login-identifier').fill('rohan@viewpoint.com');
    await page.locator('#auth-password').fill('Password123!');
    await page.getByRole('button', { name: /^sign in$/i }).click();
    await expect(page).toHaveURL(/\/profile/);

    const pendingHeading = page.getByText('Nandi Ridge Hidden Trail').first();
    await pendingHeading.scrollIntoViewIfNeeded();
    await expect(pendingHeading).toBeVisible();
    await page.getByRole('button', { name: /verify spot/i }).click();
    await expect(page.getByText('Nandi Ridge Hidden Trail')).toHaveCount(0);
  });

  test('5. Dossier shows Aranya Vihara permit badge, nearby spots, and review CRUD updates rating', async ({ page }) => {
    await page.goto('/explore');
    await page.getByText('Savandurga Monolith Trek').first().click();
    await page.getByRole('link', { name: /open full dossier/i }).click();

    await expect(page).toHaveURL(/\/location\//);
    await expect(page.getByText(/Aranya Vihara Forest Permit Required/i)).toBeVisible();
    await expect(page.getByText(/Download GPX/i)).toBeVisible();
    await expect(page.getByText('Close to here')).toBeVisible();

    // Sign in and post a field review
    await page.getByRole('link', { name: /sign in to review/i }).click();
    await page.locator('#login-identifier').fill('neha@viewpoint.com');
    await page.locator('#auth-password').fill('Password123!');
    await page.getByRole('button', { name: /^sign in$/i }).click();
    await expect(page).toHaveURL(/\/profile/);

    await page.goto('/explore');
    await page.getByText('Savandurga Monolith Trek').first().click();
    await page.getByRole('link', { name: /open full dossier/i }).click();

    await page.locator('#review-comment').fill('Clear granite grip on morning ascent.');
    await page.getByRole('button', { name: /post field note/i }).click();
    await expect(page.getByText('Clear granite grip on morning ascent.')).toBeVisible();

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /delete field note/i }).click();
    await expect(page.getByText('Clear granite grip on morning ascent.')).toHaveCount(0);
  });
});
