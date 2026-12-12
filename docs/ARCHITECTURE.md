# Architecture

QR Snip builds Manifest V3 extensions for Chromium and Firefox with WXT. Chromium runs the background as a service worker. Firefox runs a background script. Both use the same TypeScript entrypoints.

## Activation

1. `entrypoints/background.ts` handles the action and shortcut. A per-tab set prevents overlapping startups and clears in `finally`.
2. A `PROBE_CONTENT` message checks the scanner state. A missing receiver triggers runtime injection and a second probe. Only an idle scanner can accept a capture. The content script owns this state across background worker restarts.
3. The background checks the tab and URL before and after capturing the visible PNG. A validated `START_CAPTURE` carries the image, settings and invocation ID. The receiver acknowledges the ID.
4. `entrypoints/snipper.content.ts` registers one listener per document. Its `SnipperApplication` owns the current screenshot, gesture adapters and decode cancellation. It moves through idle, preparing, selecting, decoding and result states. Retry returns to selection on the original frame.
5. Dismissal or page hide aborts decoding, detaches listeners, removes the host and releases the capture. Asynchronous copy, open and decode callbacks check that the current request still owns the UI.

## Selection and decoding

`src/core/selection.ts` maps CSS viewport coordinates to the actual image width and height independently. It pads crops for the QR quiet zone, rounds outward and clamps to the image bounds. Pointer and keyboard adapters share this geometry.

The page's main thread loads the browser-produced PNG, draws only the selected crop into a temporary canvas, and reads its RGBA pixels. A copy of the buffer transfers to the inline worker while the source remains available for the browser-native fallback when strict page policy blocks worker startup.

Current hard limits are:

- 4,096 pixels on the longest decode dimension;
- 4,000,000 pixels for a decode input; and
- a 2,000,000-pixel retry budget for downscaling a large failed input.

The worker pipeline:

1. validates dimensions and exact RGBA buffer length;
2. attempts `jsQR` with `inversionAttempts: 'attemptBoth'`;
3. retries a large failed image inside the lower pixel budget; and
4. enlarges a failed small crop by 2× when its shorter dimension is below 320 pixels.

## Results and navigation

`src/core/interpreters/registry.ts` matches structured values before generic links and text. `ResultPresenter` combines the interpretation, local link assessment and preferences. `src/ui/result-card.ts` renders text and delegates actions. Settings and the visual gallery use the same renderer with synthetic data.

The content script sends `OPEN_RESULT` only after an explicit action. The background revalidates the protocol before creating a tab and returns a boolean. The clipboard fallback runs in the isolated view. See the [security model](SECURITY.md) for permission and masking rules.

## Preferences and presentation

- `src/core/settings.ts` validates and migrates settings. `src/application/settings-store.ts` reads and writes one local settings record.
- `SnipperView` mounts a closed shadow root and owns focus, selection feedback, announcements and responsive card placement. The Playwright harness uses an open root with synthetic inputs.
- `src/ui/theme-tokens.ts` and `src/ui/motion.ts` share color and interaction rules across surfaces. Runtime strings come from the typed English catalog under `public/_locales`.

Run [the full checks](QA.md) after changing a runtime boundary. The [release workflow](MAINTAINING.md) packages the same builds those checks exercise.
