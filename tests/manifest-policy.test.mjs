import { describe, expect, it } from 'vitest';
import metadata from '../package.json';
import { assertManifest } from '../scripts/manifest-policy.mjs';

const chrome = {
  manifest_version: 3,
  version: metadata.version,
  permissions: ['storage', 'activeTab', 'scripting'],
  background: { service_worker: 'background.js' },
};

describe('packaged extension permissions', () => {
  it.each([
    { permissions: [...chrome.permissions, 'tabs'] },
    { host_permissions: ['<all_urls>'] },
    { optional_permissions: ['clipboardRead'] },
    { optional_host_permissions: ['https://example.org/*'] },
    { content_scripts: [{ matches: ['<all_urls>'] }] },
    { web_accessible_resources: [{ resources: ['*'] }] },
    { externally_connectable: { ids: ['*'] } },
    { action: { default_popup: 'popup.html' } },
  ])('rejects an unexpected manifest change %o', (change) => {
    expect(() => assertManifest('chrome-mv3', { ...chrome, ...change })).toThrow();
  });

  it('requires the Firefox no-collection declaration', () => {
    const firefox = { ...chrome, background: { scripts: ['background.js'] } };
    expect(() => assertManifest('firefox-mv3', firefox)).toThrow(/data collection/);
  });
});
