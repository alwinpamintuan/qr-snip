import { expect, test, type Page } from '@playwright/test';

async function completeKeyboardSelection(page: Page): Promise<void> {
  await expect(page.getByText('Drag around a QR code')).toBeVisible();
  await page.keyboard.press('k');
  await expect(page.getByRole('button', { name: 'Select with keyboard' })).toBeHidden();
  await page.keyboard.press('Alt+ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Enter');
}

test('@critical decodes, previews, copies, and opens only after an explicit action', async ({ page }) => {
  await page.goto('/harness/?stay');
  await expect(page.getByText('Drag around a QR code')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Select with keyboard' })).toBeVisible();
  await expect(page.locator('.qr-snip-app')).toBeFocused();
  await completeKeyboardSelection(page);

  await expect(page.getByRole('heading', { name: 'example.com' })).toBeVisible();
  await expect(page.getByText('https://example.com/qr-snip', { exact: true })).toBeVisible();
  await expect(page.getByTestId('test-state')).toHaveText('Harness ready');

  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.locator('.toast')).toContainText(/Copied to clipboard|Copy failed/);
  await page.getByRole('button', { name: 'Open link' }).click();
  await expect(page.getByTestId('test-state')).toContainText('OPEN_RESULT');
  await expect(page.locator('.qr-snip-app')).toHaveCount(0);
  await expect(page).toHaveURL(/\/harness\/\?stay$/);
});

test('copy closes by default only once the clipboard succeeds', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (text: string) => {
        if (!document.body.dataset.allowCopy) throw new Error('Denied');
        document.body.dataset.copied = text;
      },
    } });
    document.execCommand = () => false;
  });
  await page.goto('/harness/');
  await completeKeyboardSelection(page);
  const copy = page.getByRole('button', { name: 'Copy' });
  await copy.click();
  await expect(page.locator('.toast')).toContainText('Copy failed');
  await page.evaluate(() => { document.body.dataset.allowCopy = 'yes'; });
  await copy.click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', 'https://example.com/qr-snip');
  await expect(page.locator('.qr-snip-app')).toHaveCount(0);
});

test('unsupported links stay copy-only and preserve whitespace', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (text: string) => { document.body.dataset.copied = text; },
    } });
  });
  await page.goto('/harness/?scenario=unsupported');
  await completeKeyboardSelection(page);
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button', { name: /Open/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', '  ftp://user@example.org\n');
  await expect(page.getByTestId('test-state')).toHaveText('Harness ready');
});

test('opening a link can leave the result available', async ({ page }) => {
  await page.goto('/harness/?keepOpen');
  await completeKeyboardSelection(page);
  await page.getByRole('button', { name: 'Open link' }).click();
  await expect(page.getByTestId('test-state')).toContainText('OPEN_RESULT');
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('pointer geometry stays direct while scan progress and result motion remain coordinated', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/harness/?scenario=pending');
  await expect(page.getByText('Drag around a QR code')).toBeVisible();
  await page.mouse.move(90, 180);
  await page.mouse.down();
  await page.mouse.move(330, 420);
  const selection = page.locator('.selection');
  await expect(selection).toHaveCSS('width', '240px');
  await expect(selection).toHaveCSS('height', '240px');
  await page.mouse.up();

  await expect(page.locator('.qr-snip-app')).toHaveClass(/is-busy/);
  await expect(page.locator('.top-bar')).toHaveAttribute('inert', '');
  await expect(page.locator('.scrim')).toHaveCSS('backdrop-filter', 'none');
  expect(await selection.evaluate((element) =>
    getComputedStyle(element, '::after').animationName)).toBe('qr-selection-scan');
  await page.evaluate(() => window.dispatchEvent(new Event('finish-decode')));
  await expect(page.getByRole('heading', { name: 'example.com' })).toBeVisible();
  await expect(selection).toHaveAttribute('aria-hidden', 'true');
  const details = page.getByRole('button', { name: 'Details' });
  await details.hover();
  const initial = await details.boundingBox();
  await details.click();
  await expect(page.getByText('/qr-snip', { exact: true })).toBeVisible();
  expect(await details.boundingBox()).toEqual(initial);
  await details.click();
  await page.getByRole('button', { name: 'Scan again' }).click();
  await expect(page.getByText('Drag around a QR code')).toBeVisible();
});

test('decoder diagnostics show the exact local image crop sent for scanning', async ({ page }) => {
  await page.goto('/harness/?scenario=not-found&diagnostics=1');
  await completeKeyboardSelection(page);

  await expect(page.getByRole('heading', { name: 'Try a wider selection' })).toBeVisible();
  const preview = page.getByRole('img', { name: 'Exact image crop sent to the QR decoder' });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveAttribute('src', /^data:image\/png;base64,/);
  await expect(page.locator('.decoder-diagnostics-summary')).toContainText(/Decoder: \d+ ms · 240 × 248 px/);
});

test('reduced motion preserves final states without repeating scan effects', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/harness/?scenario=pending');
  await completeKeyboardSelection(page);

  const selection = page.locator('.selection');
  await expect(page.locator('.qr-snip-app')).toHaveClass(/is-busy/);
  const ambient = await selection.evaluate((element) => {
    const highlight = getComputedStyle(element, '::after');
    const pulse = getComputedStyle(element, '::before');
    return {
      highlightIterations: highlight.animationIterationCount,
      highlightDuration: highlight.animationDuration,
      pulseIterations: pulse.animationIterationCount,
    };
  });
  expect(ambient.highlightIterations).toBe('1');
  expect(ambient.pulseIterations).toBe('1');
  expect(Number.parseFloat(ambient.highlightDuration)).toBeLessThanOrEqual(.001);
  await page.evaluate(() => window.dispatchEvent(new Event('finish-decode')));

  await expect(page.getByRole('heading', { name: 'example.com' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('button', { name: 'Open link' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.locator('.result-value')).toBeFocused();
});

test('@critical suspicious links expose every signal before Open anyway', async ({ page }) => {
  await page.goto('/harness/?scenario=suspicious');
  await completeKeyboardSelection(page);

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Review before opening')).toBeVisible();
  await expect(dialog).not.toContainText('user:pass');
  await expect(dialog).toContainText('••••@192.168.1.4');
  await expect(dialog.locator('.filled')).toHaveText('Close');
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  await expect(dialog.getByText(/uses an unencrypted connection/)).toBeVisible();
  await page.getByRole('button', { name: '5 findings' }).click();
  await expect(page.getByText('This link uses unencrypted HTTP.')).toBeVisible();
  await expect(page.getByText('The link contains embedded sign-in information.')).toBeVisible();
  await expect(page.getByText('The destination uses an IP address instead of a domain name.')).toBeVisible();
  await expect(page.getByText('The link points to this device or a private network.')).toBeVisible();
  await expect(page.getByText('The link uses the unusual port 8080.')).toBeVisible();
  await expect(page.getByTestId('test-state')).toHaveText('Harness ready');

  await page.getByRole('button', { name: 'Open anyway' }).click();
  await expect(page.getByTestId('test-state')).toContainText('OPEN_RESULT');
  await expect(page.locator('.qr-snip-app')).toHaveCount(0);
});

test('structured payloads show inactive summaries and preserve copy-only handling', async ({ page }) => {
  await page.goto('/harness/?scenario=wifi&stay');
  await completeKeyboardSelection(page);

  await expect(page.getByRole('heading', { name: 'Wi-Fi network' })).toBeVisible();
  await expect(page.getByText('Guest network', { exact: true })).toBeVisible();
  await expect(page.getByText('WPA', { exact: true })).toBeVisible();
  await expect(page.locator('.result-value')).toBeHidden();
  await page.getByText('Scanned value').click();
  await expect(page.locator('.result-value')).toBeVisible();
  await expect(page.locator('.result-value')).not.toContainText('local-secret');
  await expect(page.locator('.result-value')).toContainText('••••••••••');
  await expect(page.locator('.secret-value')).toHaveText('••••••••••');
  const revealPassword = page.getByRole('button', { name: 'Reveal password' });
  await expect(revealPassword).toBeVisible();
  await revealPassword.click();
  await expect(page.locator('.secret-value')).toHaveText('local-secret');
  await expect(page.getByRole('button', { name: 'Hide password' })).toBeVisible();
  await page.getByRole('button', { name: 'Copy password' }).click();
  await expect(page.locator('.toast')).toContainText(/Copied to clipboard|Copy failed/);
  await expect(page.getByRole('button', { name: 'Copy', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open link' })).toHaveCount(0);
});

test('keyboard selection stays inside a resized viewport through retry', async ({ page }) => {
  await page.goto('/harness/?scenario=not-found');
  await expect(page.getByText('Drag around a QR code')).toBeVisible();
  await page.keyboard.press('k');
  const selection = page.locator('.selection.visible');
  await expect(selection).toBeVisible();
  await page.setViewportSize({ width: 400, height: 350 });
  await expect(selection).toHaveCSS('left', '160px');
  await expect(selection).toHaveCSS('top', '110px');
  await page.keyboard.press('Enter');
  await expect(page.getByText('No QR code found')).toBeVisible();
  await expect(selection).toHaveCSS('left', '160px');
  await expect(selection).toHaveCSS('top', '110px');
});

test('a missed scan can be retried immediately with the keyboard', async ({ page }) => {
  await page.goto('/harness/?scenario=not-found');
  await completeKeyboardSelection(page);
  await expect(page.locator('.instruction')).toContainText('No QR code found');
  await expect(page.locator('.toast')).toBeEmpty();
  await expect(page.getByRole('dialog')).toBeHidden();
  const selection = page.locator('.selection.visible');
  await expect(selection).toHaveCSS('height', '248px');
  const initial = await selection.boundingBox();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(page.getByText('No QR code found')).toBeVisible();
  expect((await selection.boundingBox())?.x).toBe(initial!.x - 8);
  await page.keyboard.press('Escape');
  await expect(page.locator('[id^="qr-snip-"]')).toHaveCount(0);
});

test('keyboard selection keeps the code clear and honors the focused cancel control', async ({ page }) => {
  await page.goto('/harness/');
  await expect(page.locator('.qr-snip-app')).toBeFocused();
  await page.keyboard.press('k');
  for (let i = 0; i < 10; i++) await page.keyboard.press('Alt+ArrowUp');
  const toolbar = await page.locator('.top-bar').boundingBox();
  const selection = await page.locator('.selection').boundingBox();
  expect(toolbar!.y).toBeGreaterThan(selection!.y + selection!.height);
  await page.keyboard.press('Tab');
  const cancel = page.getByRole('button', { name: 'Cancel snip' });
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.qr-snip-app')).toHaveCount(0);
});

test('only pointer disclosures animate and rapid toggles settle on the last choice', async ({ page }) => {
  await page.goto('/harness/');
  await completeKeyboardSelection(page);
  const details = page.getByRole('button', { name: 'Details' });
  const review = page.locator('.security-review');
  await details.focus();
  await page.keyboard.press('Enter');
  await expect(review).toBeVisible();
  expect(await review.evaluate(el => el.getAnimations().length)).toBe(0);
  await page.keyboard.press('Enter');
  await details.click();
  await expect(review).toBeVisible();
  await details.click();
  await expect(review).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await details.click();
  await expect(review).toBeVisible();
  expect(await review.evaluate(el => el.getAnimations().length)).toBe(0);
});

test('confirmation can be cancelled and failed open requests are announced', async ({ page }) => {
  await page.goto('/harness/?confirm&open=fail&expanded');
  await completeKeyboardSelection(page);
  await expect(page.getByRole('button', { name: 'Details' })).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('k');
  await expect(page.getByRole('dialog')).toBeVisible();
  const open = page.getByRole('button', { name: 'Open link' });
  await open.click();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('test-state')).toHaveText('Harness ready');
  await open.click();
  await open.click();
  await expect(page.locator('.toast')).toContainText('Couldn’t open');
});

test('compact links reveal all parts and copy the complete address in place', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async (value: string) => { document.body.dataset.copied = value; } },
  }));
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto('/harness/?scenario=long-link&stay');
  await completeKeyboardSelection(page);
  const value = page.locator('.result-value');
  await expect(value).toBeVisible();
  expect(await value.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await page.getByRole('button', { name: 'Details' }).click();
  await expect(page.getByText('#seat', { exact: true })).toBeVisible();
  await expect(page.locator('.security-review dd').filter({ hasText: 'ref=' })).toContainText(/\nline=A%26B/);
  await expect(page.getByText('/train', { exact: true })).toBeVisible();
  expect(await value.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
  await page.getByRole('button', { name: 'Details' }).click();
  const copy = page.getByRole('button', { name: 'Copy' });
  await copy.click();
  await expect(copy).toHaveText('Copied');
  await expect(page.locator('body')).toHaveAttribute('data-copied', await value.innerText());
  await expect(page.getByTestId('test-state')).toHaveText('Harness ready');
});

test('after copying can start a fresh selection', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async () => {} },
  }));
  await page.goto('/harness/?rescan');
  await completeKeyboardSelection(page);
  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText('Keyboard selection ready')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('long pseudo-localized RTL content remains operable', async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 720 });
  await page.goto('/harness/?pseudo=long&dir=rtl&scenario=suspicious');
  await expect(page.locator('.qr-snip-app')).toBeFocused();
  await page.keyboard.press('k');
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(page.locator('.qr-snip-app')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('button', { name: /Open anyway/ })).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(420);
});
