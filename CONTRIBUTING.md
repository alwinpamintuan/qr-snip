# Contributing to QR Snip

QR Snip is developed feature by feature with privacy, predictable browser behavior, and evidence-backed compatibility as release constraints. Contributions should keep the default workflow simple: explicitly activate, select one QR code, review the result, then choose an action.

Participation in project spaces is governed by the [Code of Conduct](CODE_OF_CONDUCT.md). Usage questions and non-security reports should follow [SUPPORT.md](SUPPORT.md); suspected vulnerabilities must use the [private security process](.github/SECURITY.md).

## Development setup

Requirements:

- Node.js 22.13.0
- pnpm 11.9.0
- A current Chromium-based browser and Firefox 140+ for cross-browser changes

Install from the committed lockfile:

```bash
pnpm install --frozen-lockfile
pnpm exec playwright install chromium firefox
```

Run Chromium or Firefox development mode:

```bash
pnpm dev
pnpm dev:firefox
```

WXT writes generated state to `.wxt/` and browser packages to `.output/`. These directories are build products and should not be treated as source.

## Before making a change

1. Read the relevant product requirement in [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md).
2. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the runtime boundary you will touch.
3. Review [docs/SECURITY.md](docs/SECURITY.md) for changes involving decoded values, URLs, browser permissions, messaging, the clipboard, persistence, or network access.

If a change deliberately alters a documented product or security decision, update the documentation in the same commit.

Notable user-visible changes should also update the `[Unreleased]` section of [CHANGELOG.md](CHANGELOG.md).

## Architecture and code standards

- Wire WebExtension APIs in `entrypoints/`. Keep browser implementations such as canvas decoding and worker transport in `src/decoder/`.
- Keep application sequencing in `src/application/`. The second compilation in `pnpm typecheck` checks application and core code without WXT or DOM globals. Supply external dependencies through narrow interfaces.
- Keep geometry, classification, message guards, and security assessment pure where possible.
- Keep `src/ui/` responsible for presentation and gestures, not navigation policy.
- Run CPU-intensive pixel work in the decoder worker, not on the page's main thread; keep any browser-native fallback bounded to worker startup/runtime failures.
- Keep format-specific parsers in `src/core/`. Register recognition in `interpretResult` and keep the original value for Copy.
- Share security decisions through one implementation and validate them again at the privileged boundary.
- Prefer precise domain names, discriminated unions, explicit return types, and short single-purpose functions.
- Use comments for browser constraints, security invariants, and non-obvious tradeoffs—not to narrate syntax.
- Avoid speculative frameworks or abstractions. A new dependency needs a concrete capability, bundle impact, maintenance assessment, and security review.

The host page, screenshot pixels, runtime messages, and decoded payload must all be treated as untrusted input.

## Testing changes

During development, run the narrowest relevant test in watch mode. `pnpm check` is the fast local gate for types, deterministic unit tests, and locales. Decoder changes should also run `pnpm test:corpus`. Before submitting, run the complete gate:

```bash
pnpm check:full
```

The full gate adds Chromium and Firefox production builds, generated-manifest assertions, Firefox package validation, and browser automation.

Add tests with the change:

- Geometry and coordinate behavior belongs in `tests/selection.test.ts`.
- Payload classification and protocol behavior belongs in `tests/result.test.ts`.
- Destination warnings belong in `tests/link-security.test.ts`.
- Test the capture handshake and navigation guards in `tests/capture.test.ts`.
- Scanner transitions and stale completions belong in `tests/snipper-application.test.ts`. Worker transport and cancellation belong in `tests/worker-client.test.ts`.
- RGBA resource constraints belong in `tests/decode-pipeline.test.ts`.
- Decoder compatibility belongs in `tests/fixture-corpus.test.ts`.

Tests must not print screenshots, full image buffers, real credentials, or sensitive payloads. Synthetic examples should use reserved domains such as `example.com`.

## QR fixture workflow

Run `pnpm test:corpus` to generate and decode the images in memory. Edit [the corpus](tests/fixture-corpus.test.ts) to add cases. Include a reproducible payload, dimensions, transformation and expected result. Keep negative cases for patterns that could trigger false positives.

Keep generated PNGs out of Git. Document the source and redistribution rights of any external sample. Recreate reports with synthetic data to protect the original screenshot.

Compatibility claims in the README must be supported by maintained fixtures. Put experimental designs under **Best effort** until the corpus demonstrates the documented release threshold.

## UI contributions

Follow the [design system](docs/DESIGN_SYSTEM.md) and use the shared result renderer.

- Preserve the closed Shadow Root and system-font-only implementation.
- Use existing CSS custom properties and semantic colors before adding literals.
- Preserve hit areas, spacing and keyboard access when resizing controls.
- Maintain visible focus, readable hierarchy, and operability at 200% text scaling.
- Test light, dark, `prefers-contrast: more`, and `prefers-reduced-motion` modes.
- Motion should explain state changes and must not delay input or obscure the decoded value.
- Render all untrusted text with `textContent`; never inject payloads through `innerHTML`.

Do not hide or visually de-emphasize a destination hostname in favor of a friendlier label.

## Security and permission changes

Changes to permissions, content security policy, external messaging, web-accessible resources, storage, history, network access, or executable formats require an explicit security review.

The following behaviors are prohibited unless the product and threat model are intentionally redesigned:

- automatic navigation after decoding;
- remote screenshot or payload processing;
- remote URL metadata, redirect, reputation, product, or tracking lookup by default;
- broad persistent host permissions used for convenience;
- rendering decoded HTML, SVG, Markdown, scripts, or data URLs as active content;
- persisting screenshots or scan history by default.

If permissions change intentionally, update `scripts/manifest-policy.mjs`, its regression tests, the README, [privacy guide](PRIVACY.md), architecture, security model, QA plan and store disclosures together.

## Browser testing

For changes that touch capture, injection, workers, messaging, clipboard behavior, CSS, or browser APIs:

1. Run `pnpm build:all`.
2. Load `.output/chrome-mv3/` in at least one Chromium browser.
3. Load `.output/firefox-mv3/manifest.json` through Firefox temporary add-on debugging.
4. Exercise success, no-result, suspicious-link, Copy, Open, retry, and Escape behavior.
5. Verify restricted pages fail with a recoverable toolbar message.
6. Record browser versions and any untested platform in the pull request.

Use only synthetic fixture pages for screenshots or bug reports.

## Documentation style

- Describe current behavior in present tense.
- Put speculative work in the implementation plan or post-1.0 roadmap.
- Distinguish **tested**, **best effort**, and **unsupported** compatibility.
- Include exact commands, file paths, assumptions, and acceptance criteria for developer tasks.
- Keep product, architecture, security, tests, and generated-manifest documentation consistent.

## Commit and pull-request checklist

Prefer small, focused commits with an imperative summary, for example `docs: clarify Brave installation` or `fix: reject control characters in URLs`.

Before requesting review, confirm:

- [ ] The behavior and scope are documented.
- [ ] New logic has focused tests.
- [ ] `pnpm check:full` passes.
- [ ] Chromium and Firefox behavior was tested or the gap is stated.
- [ ] Permissions and generated manifests remain intentional.
- [ ] No screenshot, payload, URL, or sensitive data is logged or persisted.
- [ ] Accessibility and reduced-motion behavior were considered for UI changes.
- [ ] Compatibility claims are backed by fixtures.
- [ ] The change does not introduce automatic opening or remote lookup.
