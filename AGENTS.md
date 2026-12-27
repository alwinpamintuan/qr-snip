# Working on QR Snip

This guide applies across the repository. QR Snip is a Manifest V3 extension for Chromium and desktop Firefox, built with WXT and strict TypeScript.

## Start here

- Check `git status --short --branch`. Preserve unrelated work. Edit source files and leave `.wxt/`, `.output/` and test reports out of commits.
- Read [scanner behavior](docs/PRODUCT_SPEC.md) and [architecture](docs/ARCHITECTURE.md) for the area you are changing. Review [security](docs/SECURITY.md) before changing permissions, capture, messaging, parsing, storage, clipboard or navigation.
- Use the Node version in `.node-version` and the pnpm version in `package.json`. Run `pnpm install --frozen-lockfile` on a clean checkout. Postinstall generates the WXT types.
- Use `pnpm dev` or `pnpm dev:firefox` for an interactive build. Install the test browsers with `pnpm exec playwright install chromium firefox`.

## Change the right layer

| Area | Ownership |
| --- | --- |
| `entrypoints/background.ts` | Bind extension APIs to the capture handler and validate privileged navigation |
| `entrypoints/snipper.content.ts` | Build the scanner with its view, decoder, clipboard and messaging adapters once per document |
| `src/application/` | Capture handshake, scanner lifecycle, result presentation, settings and interfaces for external effects |
| `src/platform/` | Browser-specific clipboard, toolbar, canvas, worker transport and native QR detection |
| `src/core/` and `src/security/` | Pure geometry, decoder budgets, interpreters, message guards and link assessment |
| `src/workers/` | CPU-intensive QR decoding |
| `src/ui/` | Shared card rendering, styling and motion. Overlay, focus, gestures and placement live in `src/ui/scanner/` |
| `public/_locales/en/messages.json` and `src/i18n/messages.ts` | Runtime strings and typed keys |
| `wxt.config.ts` and `scripts/manifest-policy.mjs` | Requested permissions and independent checks of the generated manifests |

## Preserve these behaviors

- Keep application and core code independent of the DOM, WXT globals and browser adapters. `pnpm typecheck` enforces this using `tsconfig.application.json`. Supply new effects through the entrypoints.
- Start on an explicit action. Repeated activation preserves the current frame and result. Drop stale captures and asynchronous completions after navigation, retry or dismissal.
- Keep the permission set at `activeTab`, `scripting` and `storage`. A deliberate change needs a security review, manifest assertions and updated disclosures.
- Never persist, log or upload screenshots, crops or decoded content. Store only validated preferences. Use synthetic fixtures and reserved example domains for tests and evidence.
- Treat the page and payload as untrusted. Keep the production shadow root closed. Render data as text, mask credentials, and preserve the original value for explicit Copy.
- Never prefetch or automatically open a destination. Revalidate navigation in the background, including the message source. Keep unsupported protocols copy-only.
- Keep the decoder bounded and cancellable. Preserve keyboard operation, visible focus and reduced motion. Use the [design system](docs/DESIGN_SYSTEM.md) and shared result card.

## Verify and hand off

1. Add a focused regression test for the changed behavior. Use `pnpm check` for types, units and locales. Run `pnpm test:corpus` for pixel or decoder changes.
2. Run `pnpm check:full` before submitting code. It builds both browsers and runs manifest, bundle, Firefox lint and Playwright checks. The Firefox harness does not cover installation or injection. Follow [QA](docs/QA.md) for manual checks and state any gaps.
3. For packaging changes, stage new files before running `pnpm release:verify`. The source archive includes paths from `git ls-files`. Inspect the generated ZIPs locally.
4. Update affected docs and add user-visible changes to `[Unreleased]` in [CHANGELOG.md](CHANGELOG.md). Review `git diff --cached --check` and the staged diff. Keep commits focused.
5. Report what changed, checks run and outstanding risks. A push to `main` runs CI. Version bumps, release tags and store submissions are separate release actions described in [Maintaining](docs/MAINTAINING.md).
