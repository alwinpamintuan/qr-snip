import { execFileSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import metadata from '../package.json' with { type: 'json' };

export const releaseDirectory = resolve('.output', 'releases');
export const version = metadata.version;
const prefix = `${metadata.name}-${version}`;
export const runtimeArchives = ['chrome-mv3', 'firefox-mv3'].map(target => ({
  target,
  name: `${prefix}-${target}.zip`,
}));
export const sourceArchive = `${prefix}-firefox-source.zip`;

export function releaseEpoch() {
  const configured = Number(process.env.SOURCE_DATE_EPOCH);
  if (Number.isInteger(configured) && configured > 0) return configured;
  return Number(execFileSync('git', ['show', '-s', '--format=%ct', 'HEAD'], { encoding: 'utf8' }).trim());
}

export async function directoryFiles(root) {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries.filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name)).sort()
    .map(path => ({ path, name: relative(root, path).replaceAll('\\', '/') }));
}
