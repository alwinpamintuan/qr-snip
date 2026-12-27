# Testing QR Snip

Run `pnpm check` during development for types, unit tests and the English locale contract. Install Chromium and Firefox with `pnpm exec playwright install chromium firefox` before running `pnpm check:full`.

The full suite checks the QR corpus, builds both targets, verifies permissions and bundle budgets, lints Firefox and runs Playwright. Chromium loads the actual extension. Both engines exercise application flows with synthetic screenshots, production canvas cropping and controlled pixel detection. The Firefox harness does not exercise extension injection or signing.

`pnpm release:verify` runs the full suite, audits runtime dependencies and inspects the archives. See [Maintaining](MAINTAINING.md) for CI and release procedures.

Firefox lint reports an Android compatibility warning because Android support for the data collection declaration begins at version 142. The supported desktop minimum is Firefox 140.

## Test ownership

| Concern | Primary automated evidence |
| --- | --- |
| Application code compiles without DOM or WXT globals | `tsconfig.application.json` in `pnpm typecheck` |
| Scanner races, stale completions and copy truncation | `tests/snipper-application.test.ts` |
| Worker transfer, response IDs, cancellation and fallback | `tests/worker-client.test.ts` |
| Keyboard bounds, crop geometry and panel placement | `tests/selection.test.ts` |
| RGBA validation and resource limits | `tests/decode-pipeline.test.ts` |
| QR compatibility and negative corpus | `tests/fixture-corpus.test.ts` |
| Payload recognition, structured summaries and protocol allow list | `tests/result.test.ts` |
| Link warning heuristics | `tests/link-security.test.ts` |
| Capture handshake, navigation races, sender and message checks | `tests/capture.test.ts` |
| Locale keys, substitutions and RTL layout | `src/core/i18n.ts`, `scripts/assert-locales.mjs`, `e2e/flow.spec.ts` |
| Built and archived permissions, worker packaging | `scripts/manifest-policy.mjs`, `scripts/assert-manifest.mjs`, `tests/manifest-policy.test.mjs` |
| Bundle size budgets | `scripts/assert-bundle-budget.mjs` |
| Preference validation and migration | `tests/settings.test.ts` |
| Release ZIP reproducibility, metadata, and content policy | `scripts/package-release.mjs`, `scripts/inspect-release-archives.mjs` |
| Chromium installation, settings, activation, capture, page changes and navigation | `e2e/extension.spec.ts` |
| Pointer and keyboard input, focus, diagnostics, clipboard and navigation decisions on both engines | `e2e/flow.spec.ts` |

Choose the smallest test that would fail for the regression. Use a unit case for a new parser rule, geometry boundary or race. Use the shared browser harness for DOM interaction, layout and accessibility. Reserve installed-extension tests for behavior that depends on browser APIs, real pixels or the closed shadow root. The manual matrix covers the remaining platform checks.

The browser total includes the end-to-end tests. Each shared scenario runs once in Chromium and once in Firefox. The installed extension runs in Chromium only. Use `pnpm exec playwright test --list` to see the breakdown.

To refresh the README screenshot, run `pnpm check:full` and review `sample-scan.png` under `test-results/`. The Chromium extension test scans the bundled sample QR on the bundled preview background. Copy only that image to `docs/assets/sample-scan.png` after verifying the address and controls.

## Manual browser matrix

Test the current stable and previous stable where practical:

| Platform | Required browsers |
| --- | --- |
| Windows 11 | Chrome, Edge, Firefox, Firefox ESR |
| Current and previous macOS | Chrome, Edge, Firefox |
| Ubuntu LTS | Chrome or Chromium, Firefox |

Smoke-test Brave, Vivaldi, and Opera before major releases. Their toolbar behavior, shortcut settings, extension management, and store packaging may differ even though they consume the Chromium bundle.

Record the operating system, browser version, build target, commit SHA, fixture IDs, and result. Mark an untested combination explicitly rather than assuming parity.

## QR fixture coverage

The [corpus test](../tests/fixture-corpus.test.ts) generates 145 positive and 30 negative cases in memory on each run. It covers the following inputs.

- QR versions 1, 5, 10, 20, and 40;
- error correction L, M, Q, and H;
- normal, inverted, representative colored, 90° rotated, resampled, blurred, and partially occluded symbols;
- direct QR crops;
- 1080p, 1440p, 4K, and 2× device-scale screen composites; and
- deliberately invalid or non-QR images.

At least 90% of the 140 transformed symbols must decode. The 225 px regression case and all four screen selections must decode. An incorrect payload or a positive result on any negative image fails the suite.

Coverage still to add before promoting additional compatibility claims includes:

- 180° and 270° rotation, slight skew, and perspective distortion;
- invalid, reduced, and irregular quiet zones;
- JPEG/WebP artifacts and patterned backgrounds;
- rounded, dotted, gapped, gradient, logo, transparent, and decorated-eye styles;
- broader Unicode, Wi-Fi, vCard, calendar, and binary-like payloads; and
- combined transforms at several rendered sizes and display densities.

Every fixture requires deterministic generation inputs or a documented redistributable source and license.

## Interaction checks

- Activate from the toolbar and configured shortcut.
- Drag from every corner direction.
- Begin or end at each viewport edge.
- Click without dragging and make a 19-pixel selection; both must be rejected.
- Retry after no result and scan another area after success.
- Repeat activation during selection and review. Verify that the frame, selection and result stay unchanged.
- Reinject on the same document and verify one application/message-listener behavior.
- Scroll or resize between invocations.
- Test browser zoom at 50%, 80%, 100%, 125%, 175%, and 200%.
- Test Windows display scaling at 100%, 125%, 150%, and 200%.
- Pause a video on a QR code and record any capture restrictions.
- Try browser settings, new-tab pages, extension stores, built-in PDF viewers, local files, and privileged Firefox pages.
- Switch tabs, reload, navigate, or close the tab during startup and decoding; verify clean recovery with no stale UI.
- Exercise ordinary HTTPS, each suspicious-link warning, email, phone, text, oversized text, and dangerous protocols.
- Confirm no result opens until an explicit action and that warned destinations say **Open anyway**.
- Check successful Copy and Open dismiss the scanner by default. Check failure and cancelled confirmation leave the result accessible. Test both **Stay open** choices and **Scan again** after copying.
- With scrollbars visible, compare a page landmark across activation, drag and dismissal. Wheel and page keys must leave the page in place while long results remain scrollable.

## Accessibility checks

- Escape closes the selection and result states.
- The drag-first selection surface receives focus after activation; K or the compact keyboard text action enters keyboard mode, arrows move, Shift+Arrow resizes, Alt changes the step, and Enter scans.
- Selection geometry announcements are understandable and throttled with NVDA and VoiceOver.
- Result controls are reachable in a logical order and focus moves into the dialog.
- Tab and Shift+Tab remain contained within the result dialog, and retry returns focus to the active selection mode.
- Focus indicators remain visible on all surfaces.
- Screen-reader output is checked with NVDA on Firefox/Chrome and VoiceOver on Chrome/Firefox.
- Check hit areas and spacing for adjacent controls, including at high zoom.
- Text and controls meet documented WCAG AA contrast targets in light and dark modes.
- The result remains readable, scrollable, and operable at 200% text scaling.
- `prefers-contrast: more` strengthens boundaries.
- `prefers-reduced-motion` removes non-essential animation.
- Pointer capture works with mouse, pen, and touch emulation.

Keyboard-controlled selection is implemented and covered at the pure geometry and adapter boundaries. Do not claim complete WCAG 2.2 AA conformance until the screen-reader and supported-browser checks above are recorded manually.

## Performance and memory

Profile a production build on a representative mid-range machine. Record:

- action click to interactive overlay;
- main-thread time for image load, crop draw, and RGBA extraction;
- worker startup and each decode attempt;
- peak heap for 1080p, 1440p, 4K, and high-DPI captures;
- memory after five retry cycles and after `destroy()`;
- background-worker wake latency;
- content, worker, and total archive size; and
- cancellation time during an active decode.

Investigate a representative 500 × 500 decode above 300 ms, a page main-thread task above 100 ms, growth above 10% after repeated cleanup, or any resource-limit bypass. Keep additional preprocessing bounded and in a worker; do not trade away fixture accuracy through arbitrary downscaling.

## Security checks

Follow the full checklist in [SECURITY.md](SECURITY.md). At minimum, each release must confirm:

- decoded values use inactive text rendering;
- dangerous protocols fail in interpretation and at the background boundary;
- no preview, warning, or decode path triggers navigation;
- screenshots and payloads do not appear in logs or storage;
- runtime bundles contain no unreviewed network or analytics code;
- generated permissions match the documented set; and
- dependency and lockfile changes are understood.

## Release smoke test

1. Start from a clean clone and frozen dependency install.
2. Run `pnpm release:verify`.
3. Load `.output/chrome-mv3/` in a supported Chromium browser.
4. Load `.output/firefox-mv3/manifest.json` as a Firefox temporary add-on.
5. Test one conventional URL, one suspicious URL, one text value, one inverted code, and one failed selection fixture.
6. Test Copy, allow-listed Open, Open anyway, Scan again, immediate retry, diagnostic Try again, and Escape.
7. Confirm generated manifests and archives contain no unreviewed permission, remote code, source fixture, test, debug log, or secret.
8. Verify the Chromium, Firefox, and Firefox-source archives, SBOM and checksums. Verify the signed attestations when supported.
9. Verify privacy, support, security-reporting, and store-listing material.
10. Test the signed Firefox artifact when signing is part of the release.
11. Record browser versions, commit SHA, artifact hashes, reviewer, failures, accepted residual risk, and date.
