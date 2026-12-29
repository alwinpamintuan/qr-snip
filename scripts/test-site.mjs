import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { chromium, firefox, expect } from '@playwright/test';
import { preview } from 'vite';
import QRCode from 'qrcode';
import { PNG } from 'pngjs';
import { version } from './release-files.mjs';
import { siteArchives } from './package-site.mjs';

const tag = process.argv[2] ?? 'v' + version;
const names = siteArchives(tag).map(({ name }) => name);
const downloads = '.output/site/downloads';
assert.deepEqual((await readdir(downloads)).sort(), ['SHA256SUMS.txt', ...names].sort());
const checksums = await readFile(downloads + '/SHA256SUMS.txt', 'utf8');
const server = await preview({
  configFile: false, base: '/qr-snip/', build: { outDir: '.output/site' },
  preview: { host: '127.0.0.1', port: 0 },
});
const url = server.resolvedUrls.local[0];
try {
  for (const engine of [chromium, firefox]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage();
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => {
        if (response.status() >= 400) errors.push(response.url());
      });
      await page.route('**/*', route => {
        const target = route.request().url();
        if (target.startsWith(url)) return route.continue();
        errors.push('Unexpected request ' + target);
        return route.abort();
      });
      await page.goto(url);
      await expect(page.locator('footer a[href="releases.html"]')).toContainText(tag);
      const title = page.locator('.result-title');
      const code = page.locator('.sample-code');
      const card = page.locator('.result-card:not([inert])');
      await expect(card).toBeVisible();
      await expect(title).toHaveText('example.com');
      // Keep the host clipboard untouched and replace the sample destination with a spy.
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async text => { window.copied = text; } },
        });
        window.open = url => { window.opened = url; };
      });
      await page.getByRole('button', { name: 'Copy', exact: true }).click();
      await expect(page.locator('[data-action=copy]')).toContainText('Copied');
      assert.equal(await page.evaluate(() => window.copied), 'https://example.com/qr-snip');
      assert.equal(await page.evaluate(() => window.opened), undefined);
      await page.getByRole('button', { name: 'Open link' }).click();
      assert.equal(await page.evaluate(() => window.opened), 'https://example.com/qr-snip');
      await page.getByRole('button', { name: 'Details' }).click();
      await expect(page.locator('#qr-details')).toContainText('/qr-snip');

      // An interrupted replay must never replace a manual selection.
      await page.locator('#replay').click();
      await expect(page.locator('.pointer-mark')).toBeVisible();
      await page.locator('#try').click();
      await code.scrollIntoViewIfNeeded();
      const bounds = await code.boundingBox();
      async function drag(size) {
        const { x, y } = bounds;
        await page.mouse.move(x - 6, y - 6);
        await page.mouse.down();
        await page.mouse.move(x + size, y + size, { steps: 4 });
        await page.mouse.up();
      }
      await drag(50);
      await expect(page.locator('.top-bar')).toContainText('Try again');
      await drag(bounds.width + 6);
      await expect(card).toBeVisible();

      await page.emulateMedia({ reducedMotion: 'reduce' });
      await checkDemoToolbar(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole('radio', { name: 'Dark theme' }).check();
      await page.getByRole('radio', { name: 'Mint' }).check();
      const sample = page.locator('#sample');
      await expect(sample).toHaveAttribute('data-accent', 'mint');
      await expect(sample).toHaveAttribute('data-theme', 'dark');
      await page.getByRole('radio', { name: 'Wi-Fi' }).check();
      await expect(title).toHaveText('Wi-Fi network');
      await expect(page.locator('.secret-value')).not.toContainText('sample-only');
      await page.getByRole('button', { name: 'Reveal password' }).click();
      await expect(page.locator('.secret-value')).toHaveText('sample-only');
      await page.getByRole('button', { name: 'Copy password' }).click();
      assert.equal(await page.evaluate(() => window.copied), 'sample-only');
      await page.getByRole('radio', { name: 'Contact' }).check();
      await expect(card).toContainText('alex@example.com');
      await page.getByRole('radio', { name: 'Warning' }).check();
      await expect(card).toContainText('2 findings');
      await expect(card).toContainText('8080');
      await expect(page.getByRole('button', { name: 'Open anyway' })).toBeVisible();
      await page.getByRole('radio', { name: 'Calendar' }).check();
      await expect(card).toContainText('Design review');
      await page.getByRole('radio', { name: 'Location' }).check();
      await expect(card).toContainText('Rizal Park');
      await page.getByRole('radio', { name: 'Link' }).check();
      await expect(title).toHaveText('example.com');
      await page.locator('#try').press('Enter');
      await expect(page.getByRole('button', { name: 'Show result' })).toBeFocused();
      await page.keyboard.down('k');
      await expect(page.locator('kbd[data-key=k]').first()).toHaveAttribute('data-down', '');
      await page.keyboard.up('k');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Shift+ArrowRight');
      await page.keyboard.press('Enter');
      await expect(card).toBeFocused();
      await expect(page.locator('.pointer-mark')).toBeHidden();
      await page.getByRole('button', { name: 'Practice' }).press('Enter');
      await expect(page.getByRole('button', { name: 'Show result' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(card).toBeFocused();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);

      await checkImageInput(page, card);
      const detected = engine === firefox ? 'firefox' : 'chrome';
      await expect(page.locator('#download')).toHaveText(/Download for (Chrome|Firefox)/);
      await page.locator('#download').click();
      await expect(page).toHaveURL(url + 'releases.html?browser=' + detected);
      await expect(page.locator('input[name=browser]:checked')).toHaveValue(detected);
      await expect(page.locator('.history details')).toHaveCount(3);
      await expect(page.locator('.history summary svg')).toHaveCount(3);
      if (process.argv[2]) {
        await expect(page.locator('.hero p')).toContainText('Version ' + tag.slice(1));
        await expect(page.locator('.history summary').first()).toContainText(tag);
      }
      for (const browser of ['chrome', 'edge', 'brave', 'firefox']) {
        await page.locator('[name=browser][value=' + browser + ']').check();
        await expect(page.locator('.browser-shot img')).toHaveAttribute('src', 'assets/' + browser + '.png');
        await expect.poll(() => page.locator('.browser-shot img').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
        await expect(page.locator('#address')).toContainText(browser === 'firefox' ? 'about:debugging' : browser + '://extensions');
      }
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(page.locator('html')).toHaveAttribute('data-accent', 'mint');
      for (const name of [...names, 'SHA256SUMS.txt']) {
        if (name.endsWith('.zip')) {
          await page.locator('[name=browser][value=' + (name.includes('firefox') ? 'firefox' : 'chrome') + ']').check();
        }
        const link = page.locator('a[download][href="downloads/' + name + '"]');
        const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
        assert.equal(file.suggestedFilename(), name);
        const data = await readFile(await file.path());
        if (name.endsWith('.zip')) {
          const hash = createHash('sha256').update(data).digest('hex');
          assert(checksums.includes(hash + '  ' + name));
        } else assert.equal(data.toString(), checksums);
      }
      assert.deepEqual(errors, []);
      console.log(engine.name() + ' verified selection, samples, keyboard, mobile layout and downloads.');
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}

async function checkDemoToolbar(page) {
  // The Settings stylesheet caps the demo at 580px through the tablet breakpoint.
  for (const width of [320, 531, 532, 760, 761, 773, 860, 861, 1024]) {
    await page.setViewportSize({ width, height: 898 });
    const issues = await page.locator('.controls').evaluate(toolbar => {
      const bounds = toolbar.getBoundingClientRect();
      const problems = [];
      for (const group of toolbar.children) {
        const rect = group.getBoundingClientRect();
        if (rect.left < bounds.left || rect.right > bounds.right) problems.push(group.className || group.id);
      }
      const range = document.createRange();
      for (const label of toolbar.querySelectorAll('.samples span')) {
        range.selectNodeContents(label);
        if (range.getClientRects().length > 1 || label.scrollWidth > label.clientWidth) {
          problems.push(label.textContent);
        }
      }
      return problems;
    });
    assert.deepEqual(issues, [], 'Demo controls must fit at ' + width + 'px');
  }
}

async function checkImageInput(page, card) {
  const input = page.locator('#image');
  const fixture = async value => ({
    name: 'example.png', mimeType: 'image/png', buffer: await QRCode.toBuffer(value, { scale: 6 }),
  });
  await input.setInputFiles(await fixture('https://example.org/from-image'));
  await expect(card).toContainText('example.org/from-image');
  await page.getByRole('button', { name: 'Scan again' }).click();
  const image = page.locator('.sample-code img');
  await image.scrollIntoViewIfNeeded();
  const rect = await image.boundingBox();
  await page.mouse.move(rect.x + rect.width + 3, rect.y + rect.height + 3);
  await page.mouse.down();
  await page.mouse.move(rect.x - 3, rect.y - 3, { steps: 5 });
  await page.mouse.up();
  await expect(card).toContainText('example.org/from-image');

  for (const kind of ['paste', 'drop']) {
    const { buffer } = await fixture('javascript:demo-' + kind);
    await page.evaluate(({ bytes, kind }) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([Uint8Array.from(bytes)], 'image.png', { type: 'image/png' }));
      const event = new Event(kind, { bubbles: true, cancelable: true });
      Object.defineProperty(event, kind === 'paste' ? 'clipboardData' : 'dataTransfer', { value: transfer });
      document.dispatchEvent(event);
    }, { bytes: [...buffer], kind });
    await expect(card).toContainText('javascript:demo-' + kind);
    await expect(card.locator('.filled')).toHaveCount(0);
  }
  await input.setInputFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('<svg/>') });
  await expect(page.locator('#scan-status')).toContainText('PNG');
  const blank = new PNG({ width: 100, height: 100 });
  blank.data.fill(255);
  await input.setInputFiles({ name: 'blank.png', mimeType: 'image/png', buffer: PNG.sync.write(blank) });
  await expect(page.locator('.top-bar')).toContainText('No code found');
  await page.locator('#clear').click();
  await expect(card).toContainText('example.com/qr-snip');
  await expect(image).not.toHaveAttribute('src', /^blob:/);
  assert.equal(await page.evaluate(() => window.opened), 'https://example.com/qr-snip');
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), []);
  assert.deepEqual(await page.evaluate(() => Object.keys(sessionStorage).sort()), ['qr-snip-accent', 'qr-snip-theme']);
}
