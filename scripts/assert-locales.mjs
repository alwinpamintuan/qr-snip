import { readFile } from 'node:fs/promises';

const catalog = JSON.parse(await readFile('public/_locales/en/messages.json', 'utf8'));
// HTML and manifest references are outside TypeScript's key checks.
for (const [file, pattern] of [
  ['entrypoints/options/index.html', /data-text="([^"]+)"/g],
  ['wxt.config.ts', /__MSG_(\w+?)__/g],
]) {
  const source = await readFile(file, 'utf8');
  for (const [, key] of source.matchAll(pattern)) {
    if (!Object.hasOwn(catalog, key)) throw new Error(file + ' references unknown message ' + key);
  }
}

for (const [key, entry] of Object.entries(catalog)) {
  if (!entry || typeof entry.message !== 'string' || entry.message.trim().length === 0) {
    throw new Error(`Locale message ${key} must contain non-empty text.`);
  }
  const tokens = [...entry.message.matchAll(/\$([A-Z_]+)\$/gi)].map(([, name]) => name.toLowerCase());
  const placeholders = entry.placeholders ?? {};
  if (tokens.some(name => !Object.hasOwn(placeholders, name))
    || Object.entries(placeholders).some(([name, value]) => !tokens.includes(name) || !/^\$[1-9]$/.test(value.content))) {
    throw new Error('Invalid locale placeholders in ' + key);
  }
}

console.log(`Verified ${Object.keys(catalog).length} typed English runtime messages.`);
