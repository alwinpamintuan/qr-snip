import QRCode from 'qrcode';
import { chromium, expect, test, type BrowserContext, type CDPSession, type Page } from '@playwright/test';
import { resolve } from 'node:path';

let context: BrowserContext;
let fixturePage: Page;
let extensionId = '';
let browserSession: CDPSession;

test.beforeAll(async ({}, testInfo) => {
  const extensionPath = resolve('.output/chrome-mv3');
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  let worker = context.serviceWorkers()[0];
  worker ??= await context.waitForEvent('serviceworker');
  extensionId = new URL(worker.url()).host;
  browserSession = await context.browser()!.newBrowserCDPSession();
  // On first install the welcome tab takes focus. Wait for it before selecting the fixture tab.
  await expect.poll(() => context.pages().some((page) =>
    page.url() === `chrome-extension://${extensionId}/options.html?onboarding=1`,
  )).toBe(true);
  fixturePage = await context.newPage();
  await fixturePage.goto(testInfo.project.use.baseURL + '/e2e/fixtures/gallery.html');
});

test.afterAll(async () => {
  await context.close();
});

test('rapid actions keep a single capture and preserve the keyboard selection', async () => {
  const overlay = fixturePage.locator('[id^="qr-snip-"]');
  await Promise.all(Array.from({ length: 4 }, triggerAction));
  await expect(overlay).toHaveCount(1);
  const session = await context.newCDPSession(fixturePage);
  const labels = async () => (await session.send('Accessibility.getFullAXTree')).nodes.map(node => node.name?.value);
  await expect.poll(labels).toContain('Drag around a QR code');
  await fixturePage.keyboard.press('k');
  await fixturePage.keyboard.press('ArrowRight');
  const before = await fixturePage.screenshot({ animations: 'disabled' });
  const host = await overlay.elementHandle();
  await triggerAction();
  await triggerAction();
  await expect.poll(async () => (await fixturePage.screenshot({ animations: 'disabled' })).equals(before)).toBe(true);
  expect(await host?.evaluate(element => element.isConnected)).toBe(true);
  await expect(overlay).toHaveCount(1);
  await fixturePage.keyboard.press('Escape');
  await expect(overlay).toHaveCount(0);
  await session.detach();
});

async function triggerAction(): Promise<void> {
  await fixturePage.bringToFront();
  await expect.poll(() => fixturePage.evaluate(() => document.hasFocus())).toBe(true);
  const { targetInfos } = await browserSession.send('Target.getTargets', {
    filter: [{ type: 'tab', exclude: false }],
  }) as {
    targetInfos: Array<{ targetId: string; type: string; url: string }>;
  };
  const target = targetInfos.find(({ type, url }) => type === 'tab' && url === fixturePage.url());
  if (!target) throw new Error('Synthetic fixture tab target was not found.');
  await browserSession.send('Extensions.triggerAction', { id: extensionId, targetId: target.targetId });
}

test('real capture retries on the same frame, decodes and conceals credentials', async ({}, testInfo) => {
  const code = await QRCode.toDataURL('http://user:pass@192.168.1.4:8080/path', { width: 240 });
  await fixturePage.setContent(`<body style="margin: 0"><img src="${code}"></body>`);
  const session = await context.newCDPSession(fixturePage);
  // The production shadow root is closed. Inspect what assistive technology receives.
  const names = async () => {
    const tree = await session.send('Accessibility.getFullAXTree');
    return tree.nodes.map((node) => node.name?.value).join(' ');
  };
  await triggerAction();
  await expect.poll(names).toContain('Drag around a QR code');
  await fixturePage.mouse.move(460, 300);
  await fixturePage.mouse.down();
  await fixturePage.mouse.move(700, 540);
  await fixturePage.mouse.up();
  await expect.poll(names).toContain('No QR code found');
  await fixturePage.mouse.move(0, 0);
  await fixturePage.mouse.down();
  await fixturePage.mouse.move(250, 250);
  await fixturePage.mouse.up();
  await expect.poll(names).toContain('Review before opening');
  expect(await names()).toContain('192.168.1.4');
  expect(await names()).not.toContain('user:pass');
  await testInfo.attach('warning', { body: await fixturePage.screenshot(), contentType: 'image/png' });
  await fixturePage.keyboard.press('Escape');
  await session.detach();
});

test('component gallery exposes deterministic visual states', async ({}, testInfo) => {
  const gallery = await context.newPage();
  const states = [
    ['light', ''],
    ['dark', '?theme=dark'],
    ['contrast', '?contrast=more'],
    ['narrow', '?viewport=narrow'],
    ['text-200', '?scale=2'],
  ] as const;
  for (const [name, query] of states) {
    await gallery.goto(`chrome-extension://${extensionId}/gallery.html${query}`);
    await expect(gallery.getByRole('heading', { name: 'Scanner states' })).toBeVisible();
    await expect(gallery.locator('.result-card')).toHaveCount(4);
    await expect(gallery.locator('.warning')).toHaveCount(2);
    await testInfo.attach(`gallery-${name}`, {
      body: await gallery.screenshot({ fullPage: true }),
      contentType: 'image/png',
    });
  }
  await gallery.close();
});

test('onboarding explains the privacy model and options persist locally', async ({}, testInfo) => {
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html?onboarding=1`);
  await expect(options.getByRole('heading', { name: 'Settings' })).toBeHidden();
  await expect(options.locator('#intro .keys')).not.toBeEmpty();
  await expect(options.getByRole('heading', { name: 'Before your first scan' })).toBeVisible();
  await expect(options.getByText('Processing stays local')).toBeVisible();
  await expect(options.getByText('You decide what happens')).toBeVisible();

  await options.getByRole('button', { name: 'Got it' }).click();
  await expect(options.getByText('Before your first scan')).toBeHidden();
  await expect(options.getByRole('heading', { name: 'Settings' })).toBeFocused();
  await expect(options.getByLabel('Graphite')).toBeChecked();
  await expect(options.locator('#sample .result-card')).toHaveCSS('background-image', 'none');
  await expect(options.locator('#sample .filled')).toHaveCSS('background-image', 'none');
  await options.getByLabel('Dark', { exact: true }).check();
  await expect(options.getByLabel('Show link details')).toHaveCSS('background-color', 'rgb(112, 114, 119)');
  for (const color of ['Blue', 'Violet', 'Peach', 'Graphite', 'Mint']) {
    await options.getByLabel(color, { exact: true }).check();
    await expect(options.locator('#sample')).toHaveAttribute('data-accent', color.toLowerCase());
  }
  await options.getByLabel('After copying').selectOption('scan');
  await options.getByLabel('Show link details').check();
  await options.getByLabel('Always confirm before opening').check();
  await options.getByText('Advanced', { exact: true }).click();
  await options.getByLabel('Show decoder diagnostics').check();
  await expect(options.getByRole('status')).toHaveText('Saved');
  await options.reload();
  await expect(options.getByLabel('Dark', { exact: true })).toBeChecked();
  await expect(options.getByLabel('Mint')).toBeChecked();
  await expect(options.getByLabel('After copying')).toHaveValue('scan');
  await expect(options.getByLabel('Always confirm before opening')).toBeChecked();
  await expect(options.locator('#sample')).toHaveAttribute('data-accent', 'mint');
  await expect(options.locator('#sample .security-review')).toBeVisible();
  await expect(options.getByLabel('Show decoder diagnostics')).toBeChecked();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(options.getByRole('heading', { name: 'Before your first scan' })).toBeHidden();
  await expect(options.getByLabel('Mint')).toBeChecked();
  await expect(options.locator('#sample .result-card')).toBeVisible();
  await expect(options.locator('form .keys')).not.toBeEmpty();
  await testInfo.attach('settings-dark', {
    body: await options.screenshot({ fullPage: true }),
    contentType: 'image/png',
  });
  await options.setViewportSize({ width: 360, height: 800 });
  await expect(options.locator('body')).not.toHaveCSS('overflow-x', 'scroll');
  expect(await options.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await testInfo.attach('settings-dark-narrow', {
    body: await options.screenshot({ fullPage: true }),
    contentType: 'image/png',
  });
  await options.getByRole('button', { name: 'Restore defaults' }).click();
  await expect(options.getByRole('status')).toHaveText('Defaults restored');
  await expect(options.getByLabel('System')).toBeChecked();
  await expect(options.getByLabel('Graphite')).toBeChecked();
  await expect(options.getByLabel('After copying')).toHaveValue('stay');
  await options.close();
});
