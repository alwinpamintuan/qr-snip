# Architecture

QR Snip builds Manifest V3 extensions for Chromium and Firefox with WXT. Chromium runs the background as a service worker. Firefox runs a background script. Both use the same TypeScript entrypoints.

## Dependency boundaries

The entrypoints connect browser APIs to the application. The application owns the scan lifecycle and defines the interfaces it needs. The overlay and browser adapters implement those interfaces. The [Playwright harness](../e2e/harness/main.ts) uses the production application, overlay and canvas cropper. It supplies a deterministic pixel detector and a local open handler.

| To change | Start here |
| --- | --- |
| Activation, injection order and tab checks | [Capture handler](../src/application/capture.ts) and [background wiring](../entrypoints/background.ts) |
| Scan state, retry and completion behavior | [SnipperApplication and its view contract](../src/application/snipper-application.ts) |
| Crop geometry, budgets and QR recognition | [Core algorithms](../src/core/) |
| Canvas, worker lifecycle or native detection | [Browser decoder](../src/decoder/) and [worker protocol](../src/decoder/qr-decoder.worker.ts) |
| Presentation of a decode outcome or a warning | [Scan presentation](../src/application/scan-presentation.ts) and [result presenter](../src/application/result-presenter.ts) |
| Overlay input, layout, feedback and cleanup | [Scanner UI](../src/ui/scanner/) |

`pnpm typecheck` checks the whole extension and then runs a [separate TypeScript project](../tsconfig.application.json) covering application and core. The second project uses worker-compatible APIs without the DOM or WXT globals. Its explicit file list catches imports of UI, browser decoder and entrypoint source files, including type-only imports.

## Activation

1. `entrypoints/background.ts` binds the toolbar action and shortcut to `createCaptureHandler`. The handler prevents overlapping startups per tab and clears its lock in `finally`.
2. A `PROBE_CONTENT` message checks the top frame. A missing receiver triggers runtime injection and a second probe. An idle document remembers the latest invocation ID. Active scanners retain their existing frame across background worker restarts.
3. The background checks the active tab, window and URL before and after capturing a visible PNG. The top frame receives `START_CAPTURE` with the image, settings and invocation ID. The [capture receiver](../src/application/capture.ts) consumes a matching ID once and clears pending probes on page hide.
4. `entrypoints/snipper.content.ts` registers one listener per document and supplies the view, decoder, translator, clipboard and navigation functions.

## Scanner lifecycle

| State | Accepted event | Next state |
| --- | --- | --- |
| Idle | Start with a fresh frame after dismissal finishes | Preparing |
| Preparing | Snapshot loads or fails | Selecting or result with recovery instructions |
| Selecting | Pointer or keyboard completes a crop | Decoding |
| Decoding | Miss with diagnostics off | Selecting on the same frame |
| Decoding | Success, diagnostic miss or error | Result |
| Result | Retry or copy with **Scan again** | Selecting on the same frame |
| Any active state | Escape, Close or page hide | Idle |

Successful Copy and Open close by default. Failures and **Stay open** preserve the result. Each async operation checks the identity of the state that started it. Retiring a review invalidates its controls and aborts pending clipboard fallback. Closing also terminates the decoder and aborts the mounted view's event listeners and observers. Tests drive these transitions [without a browser](../tests/snipper-application.test.ts).

## Selection and decoding

`src/core/selection.ts` maps CSS viewport coordinates to the actual image width and height independently. It rounds outward and clamps to the image bounds. The first decode uses that crop. A miss can trigger one wider crop with 12.5% padding per side or at least 16 pixels, limited to the image bounds. Keyboard selections fit the current viewport on resize and retry. Pointer handlers bind once per mount. The scanner accepts a new drag only while selecting and cancels pending redraws when selection stops.

The mounted view owns the decoded PNG. Each selection reads from that same image, including retries. The cropper draws only the requested area into a bounded temporary canvas and reads its RGBA pixels. A copy of the buffer transfers to the inline worker while the source remains available for the browser-native fallback when strict page policy blocks worker startup.

The canvas and worker enforce a maximum of 4,096 pixels per side and 4,000,000 pixels total. For each crop the worker performs these steps.

1. Validate integer dimensions and exact RGBA buffer length.
2. Try `jsQR` with both polarities.
3. Retry large misses within a 2,000,000-pixel budget.
4. Try contrast normalization if the crop has sufficient tonal range.
5. When the shorter side is under 320 pixels, try enlarging the crop by up to 2× within the hard limits.

## Results and navigation

[interpretResult](../src/core/result.ts) tries Wi-Fi, contact, event and location parsers before destinations. It recognizes trimmed input, keeps the original value for copying and falls back to plain text. `ResultPresenter` combines the interpretation, local link assessment and preferences. `src/ui/result-card.ts` renders text and delegates actions. Settings uses the same renderer with a bundled example.

The content script sends `OPEN_RESULT` only after an explicit action. The background checks the extension ID and top-frame tab sender, requires an explicit scheme and revalidates the destination with the shared parser before creating a tab. The clipboard fallback runs in the isolated view. See the [security model](SECURITY.md) for permission and masking rules.

## Preferences and presentation

- `src/core/settings.ts` validates and migrates settings. `src/application/settings-store.ts` reads and writes one local settings record.
- `SnipperView` mounts a closed shadow root. Each mount gets a fresh set of DOM references, selection input, result panel and feedback timers. The Playwright harness uses an open root with synthetic inputs.
- `src/ui/theme-tokens.ts` and `src/ui/motion.ts` share color and interaction rules across surfaces. The English catalog under `public/_locales` defines the keys for `src/core/i18n.ts` through a type-only import.

Run [the full checks](QA.md) after changing a runtime boundary. The [release workflow](MAINTAINING.md) packages the same builds those checks exercise.
