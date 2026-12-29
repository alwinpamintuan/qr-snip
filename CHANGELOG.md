# Changelog

Notable changes to QR Snip are documented here. The project follows [Semantic Versioning](https://semver.org/) and keeps unreleased work at the top.

## [Unreleased]

### Added

- Scan a local image on the product site by choosing, dropping or pasting it. Try six sample codes, including a flagged link, and use the keyboard to select a crop.
- Find browser-specific downloads, illustrated installation instructions, checksums and recent release notes on the site. The Pages workflow can deploy verified packages on release publication.

### Fixed

- Keep the demo buttons and accent colors inside the toolbar at tablet widths, with each sample name on one line.
- Keep keyboard resizing inside the viewport even when the available space is smaller than the minimum selection size.
- Discard captures if the tab moves to another window, navigates or becomes inactive during startup. Ignore stale or repeated capture messages.
- Keep keyboard selections visible when the viewport shrinks and recover from interrupted pointer drags.
- Keep unsupported links and malformed contact destinations copy-only. Copy preserves surrounding whitespace.
- Warn about more local destinations, including private IPv6 addresses. Avoid treating numeric subdomains as private addresses.
- Mask Wi-Fi password fields even when an incomplete network record falls back to text.

### Changed

- Reuse the frozen image for each selection and retry. Remove the developer gallery from the installed extension.
- Clean up unexpected fields when loading stored preferences.
- Verify permissions and Firefox data collection declarations in both build folders and packaged browser ZIPs.

## [0.3.2] - 2026-12-13

### Fixed

- Keep the captured page aligned on sites that reserve space for scrollbars. Prevent scrolling behind the scanner.

### Changed

- Smooth the transition into selection, show progress inside the frame and keep the page steady through results and retry.
- Close the scanner after a successful copy or open by default. Settings let you keep either result open. Upgrading resets the previous **Stay open** copy default to **Close** and preserves **Scan again**.

## [0.3.1] - 2026-12-13

### Changed

- Review the destination beside the selected code. Expand details and warnings as needed.
- Choose a theme and accent, preview settings, and configure confirmation before opening and what happens after copying.
- Retry missed scans on the same frame. Repeating the shortcut keeps the current selection or result intact.
- Use keyboard selection, high contrast and reduced motion throughout the scanner.

### Security

- Hide embedded link credentials and Wi-Fi passwords in previews. Copy preserves the original value.
- Keep decoding and link checks local with the same browser permissions.
- Include verified checksums for both browser packages and disclose whether signed attestations are available.

## [0.2.4] - 2026-07-31

### Fixed

- Keep repeated toolbar activations from recapturing and progressively darkening an open QR Snip overlay

### Changed

- Limit public GitHub release assets to the Chromium and Firefox packages plus checksums; retain review and attestation inputs only in the time-limited workflow artifact

## [0.2.3] - 2026-07-26

### Fixed

- Include the required deterministic CycloneDX serial number so GitHub can attest release SBOMs

## [0.2.2] - 2026-07-26

### Fixed

- Install Playwright browser dependencies before the tagged release verification gate
- Stabilize cross-browser assertions for decoder diagnostics, reduced-motion focus, structured copy controls, extension reinvocation, and animated settings geometry

## [0.2.1] - 2026-07-26

### Added

- Local browser-native QR detection fallback when inline worker startup or runtime fails
- Opt-in in-memory decoder diagnostics with the exact crop sent for scanning

### Changed

- Improved bounded decode retries for tightly clipped, low-contrast, and small QR codes
- Expanded documentation and security guidance for local fallback and diagnostic preview lifetime

## [0.2.0] - 2026-07-24

### Added

- Keyboard-controlled selection with accelerated movement, resizing, live geometry announcements, and dialog focus containment
- Typed WebExtension localization foundation, external English catalog, pseudo-long/RTL tests, and separate store copy
- Typed Material 3 Expressive tokens, reusable DOM primitives, sanitized icon factory, and local visual component gallery
- Playwright Chromium/Firefox flow coverage, real Chromium action activation, synthetic hostile-page fixtures, Firefox package validation, and Windows/Linux CI browser gates
- First-run privacy education and an extension-owned settings page with versioned theme, close-after-copy, and local decoder-diagnostics preferences
- Ordered result interpreters with inactive Wi-Fi, vCard, calendar, and geo summaries plus exact-text fallback for malformed payloads
- Deterministic Chromium/Firefox packaging, archive inspection, bundle budgets, CycloneDX SBOM, checksums, provenance attestations, and protected per-store submission jobs
- Typed, dependency-free spring motion presets with animation replacement and reduced-motion handling across scanning, onboarding, and preferences
- Masked Wi-Fi password previews with explicit reveal, hide, and password-only copy controls

### Changed

- Refined the overlay with stronger expressive shape contrast, state hierarchy, elevation, and responsive behavior
- Reduced activation work by removing duplicate decoder code, overlapping capture with dormant injection, and reusing injected listeners
- Prioritized drag selection with a compact keyboard alternative, contextual shortcut keycap, and lighter entrance effects
- Split the fast `pnpm check` development loop from the comprehensive `pnpm check:full` browser and packaging gate
- Normalized Preferences spacing and typography while reducing control and onboarding-card geometry
- Kept pointer selection geometry frame-direct while adding coordinated selection, scanning, result, warning, retry, toast, and dismissal feedback
- Upgraded onboarding cards, preference controls, status feedback, theme continuity, and toggle motion

### Security

- Wi-Fi credentials stay masked in both the structured summary and payload preview until explicitly revealed
- Password-only copy retains the local-only, in-memory workflow and leaves the exact decoded payload unchanged

## [0.1.0] - 2026-07-22

### Added

- Visible-tab QR selection through a frozen snipping interface
- Local worker-based decoding with normal, inverted, bounded large-image, and small-code retry paths
- Preview-first URL, email, phone, and text handling
- Deterministic warnings for insecure, credential-bearing, internationalized, IP-address, private-network, and unusual-port destinations
- Material 3 Expressive light, dark, increased-contrast, and reduced-motion UI
- Chromium and Firefox Manifest V3 builds
- Deterministic positive and negative QR compatibility corpus
- Contributor, architecture, security, QA, delivery, and post-1.0 roadmap documentation

### Changed

- Raised the development runtime minimum to Node.js 22.13 to match the pinned pnpm release

### Security

- Navigation requires an explicit action and is restricted to `http`, `https`, `mailto`, and `tel`
- Screenshots and payloads remain in memory and are not uploaded or persisted
- Generated manifests are checked for least-privilege permissions and exposed runtime surfaces

[Unreleased]: https://github.com/alwinpamintuan/qr-snip/compare/v0.3.2...HEAD
[0.3.2]: https://github.com/alwinpamintuan/qr-snip/releases/tag/v0.3.2
[0.3.1]: https://github.com/alwinpamintuan/qr-snip/releases/tag/v0.3.1
[0.2.4]: https://github.com/alwinpamintuan/qr-snip/releases/tag/v0.2.4
[0.2.3]: https://github.com/alwinpamintuan/qr-snip/releases/tag/v0.2.3
[0.2.2]: https://github.com/alwinpamintuan/qr-snip/releases/tag/v0.2.2
[0.2.1]: https://github.com/alwinpamintuan/qr-snip/releases/tag/v0.2.1
[0.2.0]: https://github.com/alwinpamintuan/qr-snip/releases/tag/v0.2.0
[0.1.0]: https://github.com/alwinpamintuan/qr-snip/releases/tag/v0.1.0
