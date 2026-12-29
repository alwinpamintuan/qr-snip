import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const output = resolve('.output/site');
const downloads = join(output, 'downloads');
const read = path => readFile(path, 'utf8');
const versionPattern = /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

export function siteArchives(tag) {
  if (!versionPattern.test(tag)) throw new Error('Invalid release tag');
  return ['chrome-mv3', 'firefox-mv3'].map(target => ({
    target, name: 'qr-snip-' + tag.slice(1) + '-' + target + '.zip',
  }));
}

function historyEntry({ tag_name: tag, published_at, body }) {
  if (!versionPattern.test(tag)) throw new Error('Unexpected version in release history');
  const date = new Date(published_at).toISOString().slice(0, 10);
  // Keep user-supplied markup and template markers literal in the page.
  const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('{', '&#123;');
  const notes = [...(body ?? '').split(/^### Installation/m)[0].matchAll(/^- (.+)$/gm)].slice(0, 3)
    .map(([, line]) => escape(line.replace(/\*\*|`/g, ''))).join(' ');
  const display = new Date(date).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
  const description = notes || '<a href="https://github.com/alwinpamintuan/qr-snip/releases/tag/' +
    tag + '">Read release notes on GitHub</a>';
  return '<details><summary class="field">' + tag + '<time datetime="' + date + '">' +
    display + '</time>{{icon:chevron-down}}</summary><p>' + description + '</p></details>';
}

export async function packageSite(tag, input, releases, preview = false) {
  const version = tag.slice(1);
  const vars = { version, buildLabel: preview ? 'Local preview build' : 'Version ' + version };
  vars.history = releases.slice(0, 3).map(historyEntry).join('\n');

  // The source ZIP and the rest of the private release directory must never be published.
  const checksums = await read(join(input, 'SHA256SUMS.txt'));
  const verified = [];
  for (const { name, target } of siteArchives(tag)) {
    const file = await readFile(join(input, name));
    const hash = createHash('sha256').update(file).digest('hex');
    const line = hash + '  ' + name;
    if (!checksums.split(/\r?\n/).includes(line)) throw new Error('Checksum mismatch for ' + name);
    verified.push({ name, file, line });
    vars[target.split('-')[0]] = name;
  }

  await mkdir(downloads, { recursive: true });
  for (const { name, file } of verified) await writeFile(join(downloads, name), file);
  await writeFile(join(downloads, 'SHA256SUMS.txt'), verified.map(item => item.line).join('\n') + '\n');

  for (const page of ['index.html', 'releases.html']) {
    const canonical = 'https://alwinpamintuan.github.io/qr-snip/' + (page === 'index.html' ? '' : page);
    const source = await read('site/' + page);
    const title = source.match(/<title>(.*?)<\/title>/)[1];
    const description = source.match(/<meta name="description" content="([^"]+)"/)[1];
    const template = source.replace('{{history}}', () => vars.history)
      .replace('<link rel="icon" href="assets/icon.png">', `<link rel="canonical" href="${canonical}">
    <link rel="icon" sizes="16x16" href="assets/icon-16.png">
    <link rel="icon" sizes="32x32" href="assets/icon.png">
    <link rel="apple-touch-icon" href="assets/touch.png">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:type" content="website">
    <meta property="og:url" content="${canonical}">
    <meta property="og:image" content="https://alwinpamintuan.github.io/qr-snip/assets/social.png">
    <meta property="og:image:width" content="1280">
    <meta property="og:image:height" content="640">
    <meta property="og:image:alt" content="QR Snip. Scan what’s already on your screen.">
    <meta name="twitter:card" content="summary_large_image">`);
    for (const [, key, icon] of template.matchAll(/{{(icon:([a-z-]+))}}/g)) {
      const svg = await read('node_modules/lucide-static/icons/' + icon + '.svg');
      vars[key] = svg.slice(svg.indexOf('<svg')).replace('<svg', '<svg aria-hidden="true"');
    }
    const html = template.replace(/{{([^}]+)}}/g, (_, key) => {
      if (!Object.hasOwn(vars, key)) throw new Error('Unknown site field ' + key);
      return vars[key];
    });
    await writeFile(join(output, page), html.replaceAll('\r\n', '\n'));
  }
  console.log('Built QR Snip ' + version + ' in ' + output);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const releases = JSON.parse(await read('.output/published.json'));
  const tag = releases[0]?.tag_name;
  if (releases.some(item => item.draft || !item.published_at) || !versionPattern.test(tag)) {
    throw new Error('Expected published releases, newest first');
  }
  // Only approved static files cross from the UI build into the Pages artifact.
  // An existing output directory would risk serving obsolete files.
  await mkdir(output);
  await mkdir(join(output, 'assets'));
  for (const file of ['site.js', 'site.css']) {
    await copyFile(join('.output/reviewed', file), join(output, file));
  }
  for (const asset of [
    'brave.png', 'chrome.png', 'edge.png', 'firefox.png', 'icon-16.png', 'icon.png', 'icon.svg',
    'jsQR-license.txt', 'license.txt', 'lucide-license.txt', 'preview.jpg', 'punycode-license.txt',
    'sample-scan.png', 'social.png', 'touch.png',
  ]) {
    await copyFile(join('.output/reviewed/assets', asset), join(output, 'assets', asset));
  }
  await packageSite(tag, '.output/releases', releases);
}
