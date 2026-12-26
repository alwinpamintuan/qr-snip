# Architecture

QR Snip builds Manifest V3 extensions for Chromium and Firefox with WXT. Chromium runs the background as a service worker. Firefox runs a background script. Both use the same TypeScript entrypoints.

## Activation

1. `entrypoints/background.ts` handles the action and shortcut. A per-tab set prevents overlapping startups and clears in `finally`.
2. A `PROBE_CONTENT` message checks the top frame. A missing receiver triggers runtime injection and a second probe. An idle document remembers the latest invocation ID. Active scanners retain their existing frame across background worker restarts.
3. The background checks the active tab, window and URL before and after capturing a visible PNG. The top frame receives `START_CAPTURE` with the image, settings and invocation ID. The [capture receiver](../src/application/capture-receiver.ts) consumes a matching ID once and clears pending probes on page hide.
4. `entrypoints/snipper.content.ts` registers one listener per document. Its `SnipperApplication` owns the current screenshot, gesture adapters and decode cancellation. It moves through idle, preparing, selecting, decoding and result states. Retry returns to selection on the original frame.
5. Dismissal or page hide aborts decoding, detaches listeners, removes the host and releases the capture. Asynchronous copy, open and decode callbacks check that the current request still owns the UI.

## Selection and decoding

`src/core/selection.ts` maps CSS viewport coordinates to the actual image width and height independently. It rounds outward and clamps to the image bounds. The first decode uses that crop. A miss can trigger one wider crop with 12.5% padding per side or at least 16 pixels, limited to the image bounds. Keyboard selections fit the current viewport on resize and retry.

The page's main thread loads the browser-produced PNG, draws only the selected crop into a temporary canvas, and reads its RGBA pixels. A copy of the buffer transfers to the inline worker while the source remains available for the browser-native fallback when strict page policy blocks worker startup.

The canvas and worker enforce a maximum of 4,096 pixels per side and 4,000,000 pixels total. For each crop the worker performs these steps.

1. Validate integer dimensions and exact RGBA buffer length.
2. Try `jsQR` with both polarities.
3. Retry large misses within a 2,000,000-pixel budget.
4. Try contrast normalization if the crop has sufficient tonal range.
5. When the shorter side is under 320 pixels, try enlarging the crop by up to 2× within the hard limits.

## Results and navigation

`src/core/interpreters/registry.ts` tries structured data before destinations. Each interpreter returns a result or `null`. The registry uses trimmed input for recognition, keeps the original value for copying and falls back to plain text. `ResultPresenter` combines the interpretation, local link assessment and preferences. `src/ui/result-card.ts` renders text and delegates actions. Settings and the visual gallery use the same renderer with synthetic data.

The content script sends `OPEN_RESULT` only after an explicit action. The background checks the extension ID and top-frame tab sender, requires an explicit scheme and revalidates the destination with the shared parser before creating a tab. The clipboard fallback runs in the isolated view. See the [security model](SECURITY.md) for permission and masking rules.

## Preferences and presentation

- `src/core/settings.ts` validates and migrates settings. `src/application/settings-store.ts` reads and writes one local settings record.
- `SnipperView` mounts a closed shadow root and owns focus, selection feedback, announcements and responsive card placement. The Playwright harness uses an open root with synthetic inputs.
- `src/ui/theme-tokens.ts` and `src/ui/motion.ts` share color and interaction rules across surfaces. Runtime strings come from the typed English catalog under `public/_locales`.

Run [the full checks](QA.md) after changing a runtime boundary. The [release workflow](MAINTAINING.md) packages the same builds those checks exercise.
