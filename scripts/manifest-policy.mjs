import { deepStrictEqual, equal } from 'node:assert/strict';
import metadata from '../package.json' with { type: 'json' };

/** Apply the same policy to build directories and the actual distribution ZIPs. */
export function assertManifest(target, manifest) {
  equal(manifest.manifest_version, 3, target + ' must use Manifest V3');
  equal(manifest.version, metadata.version, target + ' version must match package.json');
  deepStrictEqual(manifest.permissions?.toSorted(), ['activeTab', 'scripting', 'storage'],
    target + ' permissions changed');
  for (const field of [
    'host_permissions', 'optional_host_permissions', 'optional_permissions',
    'content_scripts', 'web_accessible_resources',
  ]) {
    deepStrictEqual(manifest[field] ?? [], [], target + ' unexpectedly declares ' + field);
  }
  equal(manifest.externally_connectable, undefined, target + ' unexpectedly enables external messaging');
  equal(manifest.action?.default_popup, undefined, target + ' must dispatch toolbar clicks to the background');

  const gecko = manifest.browser_specific_settings?.gecko;
  if (target === 'firefox-mv3') {
    deepStrictEqual(manifest.background?.scripts, ['background.js'], 'Missing Firefox background script');
    deepStrictEqual(gecko?.data_collection_permissions, { required: ['none'] },
      'Firefox data collection policy changed');
  } else {
    equal(target, 'chrome-mv3', 'Unknown manifest target');
    equal(gecko, undefined, 'Unexpected Firefox settings in the Chromium package');
    equal(manifest.background?.service_worker, 'background.js', 'Missing Chromium service worker');
  }
}
