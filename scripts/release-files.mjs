import { resolve } from 'node:path';
import metadata from '../package.json' with { type: 'json' };

export const releaseDirectory = resolve('.output', 'releases');
export const version = metadata.version;
const prefix = `${metadata.name}-${version}`;
export const runtimeArchives = ['chrome-mv3', 'firefox-mv3'].map(target => ({
  target,
  name: `${prefix}-${target}.zip`,
}));
export const sourceArchive = `${prefix}-firefox-source.zip`;
