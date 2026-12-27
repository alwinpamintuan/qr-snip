import { expect, test, type Page } from '@playwright/test';

// Record the browser handoff without touching the system clipboard.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (value: string) => {
        if (document.body.dataset.denyCopy) throw new Error('Denied');
        document.body.dataset.copied = value;
      },
    } });
    document.execCommand = () => false;
  });
});

async function keyboardScan(page: Page, query: string) {
  await page.goto('/harness/?' + query);
  await expect(page.locator('.qr-snip-app')).toBeFocused();
  await page.keyboard.press('k');
  await page.keyboard.press('Enter');
}

test('@critical a compact review keeps the full address available for Copy and Open', async ({ page }) => {
  const url = 'https://tickets.example.org/train?ref=' + '1234567890'.repeat(36) + '&line=A%26B#seat';
  await page.setViewportSize({ width: 375, height: 740 });
  await keyboardScan(page, 'scenario=long-link&stay&keepOpen');
  await expect(page.getByRole('heading', { name: 'tickets.example.org' })).toBeVisible();
  const value = page.locator('.result-value');
  expect(await value.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  const details = page.getByRole('button', { name: 'Details' });
  await details.click();
  await expect(page.getByText('/train', { exact: true })).toBeVisible();
  await expect(page.locator('dd').filter({ hasText: 'ref=' })).toContainText(/\nline=A%26B/);
  await expect(page.getByText('#seat', { exact: true })).toBeVisible();
  expect(await value.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
  await details.click();

  const copy = page.getByRole('button', { name: 'Copy' });
  await copy.click();
  await expect(copy).toHaveText('Copied');
  await expect(page.locator('body')).toHaveAttribute('data-copied', url);
  await expect(page.locator('body')).not.toHaveAttribute('data-opened');
  await page.getByRole('button', { name: 'Open link' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-opened', url);
  await details.click();
  await expect(details).toHaveAttribute('aria-expanded', 'true');
});

test('@critical a warning masks credentials, traps focus and requires Open anyway', async ({ page }) => {
  await keyboardScan(page, 'scenario=suspicious');
  const dialog = page.getByRole('dialog');
  const close = dialog.getByRole('button', { name: 'Close' });
  await expect(close).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.locator('.result-value')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(close).toBeFocused();
  await expect(dialog).toContainText('••••@192.168.1.4');
  await dialog.getByRole('button', { name: '5 findings' }).click();
  await expect(dialog.getByRole('listitem')).toHaveCount(5);
  await expect(dialog.getByText(/unusual port 8080/)).toBeVisible();
  await expect(dialog).not.toContainText('user:pass');
  await expect(page.locator('body')).not.toHaveAttribute('data-opened');
  await dialog.getByRole('button', { name: 'Open anyway' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-opened', 'http://user:pass@192.168.1.4:8080/path');
  await expect(dialog).toHaveCount(0);
});

test('copy-only text survives a denied clipboard and closes after a successful retry', async ({ page }) => {
  await keyboardScan(page, 'scenario=unsupported');
  const copy = page.getByRole('button', { name: 'Copy' });
  await expect(copy).toBeVisible();
  await expect(page.getByRole('button', { name: /Open/ })).toHaveCount(0);
  await page.evaluate(() => { document.body.dataset.denyCopy = 'yes'; });
  await copy.click();
  await expect(page.locator('.toast')).toContainText('Copy failed');
  await page.evaluate(() => { delete document.body.dataset.denyCopy; });
  await copy.click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', '  ftp://user@example.org\n');
  await expect(page.locator('.qr-snip-app')).toHaveCount(0);
});

test('Wi-Fi credentials stay hidden until revealed and copy separately before rescan', async ({ page }) => {
  await keyboardScan(page, 'scenario=wifi&rescan');
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Scanned value').click();
  await expect(dialog.locator('.result-value')).toBeVisible();
  await expect(dialog).not.toContainText('local-secret');
  await expect(dialog.getByRole('button', { name: /Open/ })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Reveal password' }).click();
  await expect(dialog.locator('.secret-value')).toHaveText('local-secret');
  await dialog.getByRole('button', { name: 'Hide password' }).click();
  await expect(dialog).not.toContainText('local-secret');
  await dialog.getByRole('button', { name: 'Copy password' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', 'local-secret');
  await expect(page.getByText('Keyboard selection ready')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('button', { name: 'Reveal password' })).toBeVisible();
});

test('reverse drag respects reduced motion and keeps Details under the pointer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/harness/?scenario=pending');
  await expect(page.getByText('Drag around a QR code')).toBeVisible();
  await page.mouse.click(330, 420);
  await expect(page.getByText('Select a slightly larger area.')).toBeVisible();
  await page.mouse.down();
  await page.mouse.move(90, 180);
  const selection = page.locator('.selection');
  await expect.poll(() => selection.boundingBox()).toEqual({ x: 90, y: 180, width: 240, height: 240 });
  await page.mouse.up();
  await expect(page.locator('.top-bar')).toHaveAttribute('inert', '');
  await page.mouse.click(700, 320);
  expect(await selection.boundingBox()).toEqual({ x: 90, y: 180, width: 240, height: 240 });
  expect(await selection.evaluate(el => el.getAnimations({ subtree: true })
    .some(animation => animation.effect?.getTiming().iterations === Infinity))).toBe(false);
  await page.evaluate(() => window.dispatchEvent(new Event('finish-decode')));

  const details = page.getByRole('button', { name: 'Details' });
  await details.hover();
  const before = await details.boundingBox();
  await details.click();
  await expect(page.getByText('/qr-snip', { exact: true })).toBeVisible();
  expect(await details.boundingBox()).toEqual(before);
  await page.getByRole('button', { name: 'Scan again' }).click();
  await expect(page.getByText('Drag around a QR code')).toBeVisible();
});

test('diagnostics show the actual padded retry crop after a keyboard resize', async ({ page }) => {
  await page.goto('/harness/?scenario=not-found&diagnostics');
  await page.getByRole('button', { name: 'Select with keyboard' }).click();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Enter');
  const preview = page.getByRole('img', { name: 'Exact image crop sent to the QR decoder' });
  // The 240 × 248 selection gains 12.5% padding on each side.
  await expect(preview).toHaveJSProperty('naturalWidth', 300);
  await expect(preview).toHaveJSProperty('naturalHeight', 310);
  await expect(page.locator('.decoder-diagnostics-summary')).toContainText(/Decoder: \d+ ms · 300 × 310 px/);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Keyboard selection ready')).toBeVisible();
});

test('a missed selection stays editable after resize and Enter honors focused Cancel', async ({ page }) => {
  await page.goto('/harness/?scenario=not-found');
  await expect(page.locator('.qr-snip-app')).toBeFocused();
  await page.keyboard.press('k');
  const selection = page.locator('.selection');
  await page.setViewportSize({ width: 400, height: 540 });
  await expect.poll(async () => {
    const box = await selection.boundingBox();
    return box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 400 && box.y + box.height <= 540;
  }).toBe(true);
  const fitted = await selection.boundingBox();
  await page.keyboard.press('Enter');
  await expect(page.getByText('No QR code found')).toBeVisible();
  expect(await selection.boundingBox()).toEqual(fitted);
  await page.keyboard.press('ArrowLeft');
  expect((await selection.boundingBox())?.x).toBe(fitted!.x - 8);
  for (let i = 0; i < 10; i++) await page.keyboard.press('Alt+ArrowUp');
  const toolbar = await page.locator('.top-bar').boundingBox();
  const box = await selection.boundingBox();
  expect(toolbar!.y).toBeGreaterThanOrEqual(box!.y + box!.height);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Cancel snip' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.qr-snip-app')).toHaveCount(0);
});

test('a narrow RTL confirmation supports cancellation and retry after a failed open', async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 720 });
  await keyboardScan(page, 'pseudo=long&dir=rtl&confirm&failOnce&expanded');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: /Details/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.qr-snip-app')).toHaveAttribute('dir', 'rtl');
  const box = await dialog.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(420);
  const open = dialog.getByRole('button', { name: /Open link/ });
  await open.click();
  await expect(dialog.getByRole('button', { name: /Cancel/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(open).toBeFocused();
  await expect(page.locator('body')).not.toHaveAttribute('data-opened');
  await open.click();
  await open.click();
  await expect(page.locator('.toast')).toContainText('Couldn’t open');
  await open.click();
  await expect(page.locator('body')).toHaveAttribute('data-opened', 'https://example.com/qr-snip');
  await expect(dialog).toHaveCount(0);
});
