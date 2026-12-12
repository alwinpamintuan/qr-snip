import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { releaseDirectory, runtimeArchives, version } from './release-files.mjs';

const tag = `v${version}`;
const tagged = process.env.GITHUB_REF_TYPE === 'tag';
if (tagged && process.env.GITHUB_REF_NAME !== tag) {
  throw new Error(`Expected tag ${tag}, received ${process.env.GITHUB_REF_NAME}.`);
}

const changelog = await readFile('CHANGELOG.md', 'utf8');
const changes = changelogSection(changelog, version);
if (tagged && !changes) throw new Error(`Missing changelog for ${tag}.`);
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const signing = process.env.ATTEST === 'true'
  ? 'See the GitHub attestations for build provenance and the SBOM.'
  : 'This build has no signed GitHub attestations.';
const notes = `${changes || changelogSection(changelog, 'Unreleased') || 'Development build.'}

### Installation

- Chromium and Brave users can extract the Chrome ZIP and select **Load unpacked** in developer mode.
- Firefox 140+ users can load the unsigned Firefox ZIP temporarily through **about:debugging**.
- Verify both downloads with **SHA256SUMS.txt**.

Built from commit \`${commit}\`. ${signing}

QR Snip decodes locally and requests only activeTab, scripting and storage. Browser-owned pages and extension stores restrict capture.
`;
await writeFile(join(releaseDirectory, 'RELEASE_NOTES.md'), notes);

const checksums = await Promise.all(runtimeArchives.map(async ({ name }) => {
  const archive = await readFile(join(releaseDirectory, name));
  return `${createHash('sha256').update(archive).digest('hex')}  ${name}`;
}));
await writeFile(join(releaseDirectory, 'SHA256SUMS.txt'), checksums.join('\n') + '\n');

function changelogSection(changelog, heading) {
  const marker = `## [${heading}]`;
  const start = changelog.indexOf(marker);
  if (start < 0) return '';
  const contentStart = changelog.indexOf('\n', start + marker.length);
  if (contentStart < 0) return '';
  const next = changelog.indexOf('\n## [', contentStart);
  return changelog.slice(contentStart + 1, next < 0 ? undefined : next).trim();
}
