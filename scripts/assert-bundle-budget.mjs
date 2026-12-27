import { directoryFiles, runtimeArchives } from './release-files.mjs';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';

const targets = runtimeArchives.map(archive => archive.target);
const budgets = {
  'content-scripts/snipper.js': 220_000,
  'background.js': 40_000,
  total: 325_000,
};

for (const target of targets) {
  const root = resolve('.output', target);
  const files = await directoryFiles(root);
  const sizes = new Map(await Promise.all(files.map(async (file) => [
    file.name,
    (await stat(file.path)).size,
  ])));
  for (const [path, budget] of Object.entries(budgets)) {
    const actual = path === 'total'
      ? [...sizes.values()].reduce((sum, size) => sum + size, 0)
      : sizes.get(path);
    if (actual === undefined) throw new Error(`${target} is missing budgeted asset ${path}.`);
    if (actual > budget) throw new Error(`${target} ${path} is ${actual} bytes; budget is ${budget}.`);
  }
  const sourceMaps = [...sizes.keys()].filter((path) => path.endsWith('.map'));
  if (sourceMaps.length > 0) throw new Error(`${target} contains source maps: ${sourceMaps.join(', ')}`);
  console.log(`${target}: ${sizes.size} files, ${[...sizes.values()].reduce((sum, size) => sum + size, 0)} bytes.`);
}
