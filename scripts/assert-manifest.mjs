import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { runtimeArchives } from './release-files.mjs';
import { assertManifest } from './manifest-policy.mjs';

const targets = runtimeArchives.map(archive => archive.target);

for (const target of targets) {
  const path = resolve('.output', target, 'manifest.json');
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  assertManifest(target, manifest);

  const contentBundle = await readFile(resolve('.output', target, 'content-scripts', 'snipper.js'), 'utf8');
  if (!contentBundle.includes('createObjectURL') || !contentBundle.includes('Blob')) {
    throw new Error(`${target} content bundle does not contain the inline decoder worker bootstrap.`);
  }
  if (contentBundle.includes('/assets/qr-decoder.worker-')) {
    throw new Error(`${target} content bundle still references a cross-origin decoder worker asset.`);
  }
}

console.log(`Verified least-privilege manifests for ${targets.join(' and ')}.`);
