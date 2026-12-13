# QR Snip

[![CI](https://github.com/alwinpamintuan/qr-snip/actions/workflows/ci.yml/badge.svg)](https://github.com/alwinpamintuan/qr-snip/actions/workflows/ci.yml)

Select a QR code in the visible part of a browser tab. QR Snip freezes the page, decodes the selection locally and lets you inspect the result before copying or opening it.

## Install

Download the browser ZIP and `SHA256SUMS.txt` from [Releases](https://github.com/alwinpamintuan/qr-snip/releases). These are unsigned development builds.

- **Brave, Chrome and Edge** — Extract the Chrome ZIP, open your browser’s extensions page, enable developer mode and choose **Load unpacked**. Select the folder containing `manifest.json`.
- **Firefox 140+ on desktop** — Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and select the Firefox ZIP. Temporary installations end when Firefox closes.

## Scan

1. Click the toolbar button or press **Ctrl+Shift+Q** (**Command+Shift+Q** on macOS). Settings shows the actual shortcut assigned by your browser.
2. Drag around one complete code with a small margin. If the scan misses, select again on the frozen frame.
3. Review the hostname and expand **Details** or the warning findings. Choose **Copy**, **Open** or **Scan again**. Escape closes the scanner.

Prefer the keyboard? Press **K**, move with the arrows, hold **Shift** to resize or **Alt** for larger steps, then press **Enter** to scan. Pressing the toolbar shortcut again preserves the current selection or result.

The scanner closes after a successful copy or open. If either action fails, the result stays available. In Settings, choose **Stay open** for either action or **Scan again** after copying. You can also preview a theme or accent, expand details by default and require confirmation before opening. Advanced diagnostics show the local crop, dimensions and elapsed time.

## Privacy and link review

Only preferences are stored. The extension uses `activeTab` and `scripting` after activation and `storage` for preferences. Screenshots and decoded values stay in memory. QR Snip performs no remote lookups and keeps no scan history.

HTTP, credentials, internationalized domains, IP addresses, local networks and unusual ports trigger warnings. A link without warnings can still be unsafe.

| Content | Available actions |
| --- | --- |
| Web links | Review the hostname and findings, copy or open |
| Email and phone | Copy or hand off to the configured app |
| Wi-Fi | Inspect network information, reveal or copy the password, or copy the payload |
| Contacts, events, locations, text and unsupported protocols | Review and copy |

**Copy includes the full value**, even if shortened or masked in the preview. Opening a link preserves its embedded credentials.

## Compatibility

| Compatibility | QR design or condition |
| --- | --- |
| **Tested** | Standard square modules; normal and inverted colors; representative high-contrast brand colors; 90° rotation; moderate resampling, blur, and partial occlusion; QR versions 1, 5, 10, 20, and 40; error correction L, M, Q, and H; 1080p, 1440p, 4K, and high-DPI screen composites |
| **Best effort** | Rounded, dotted, connected, or gapped modules; gradients and multicolor designs; transparent backgrounds; small centered logos; decorated finder eyes; perspective or skew; stronger compression; QR codes in paused video |
| **Not supported** | Micro QR, rMQR, Data Matrix, Aztec, PDF417, and 1D barcodes; reliably choosing among multiple codes in one selection; severely cropped symbols; missing finder patterns; decoration that exceeds error-correction capacity; very low-contrast or extremely small codes |

See the [fixture corpus](tests/fixtures/qr/manifest.json) for tested examples. Zoom in for small codes and pause video on a sharp frame. Browser settings pages and extension stores often block capture. Protected video can appear blank.

## Development

Use Node.js from [`.node-version`](.node-version) and pnpm from [`package.json`](package.json).

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium firefox
pnpm dev
```

| Command | Purpose |
| --- | --- |
| `pnpm dev:firefox` | Start Firefox development |
| `pnpm check` | Check types, units and locales |
| `pnpm check:full` | Add decoder fixtures, both builds, permissions, bundle limits, Firefox lint and browser tests |
| `pnpm build:all` | Build `.output/chrome-mv3` and `.output/firefox-mv3` |
| `pnpm release:verify` | Run the full suite, audit production dependencies and inspect generated releases |

## Project guides

- [Scanner behavior](docs/PRODUCT_SPEC.md) · [Design system](docs/DESIGN_SYSTEM.md) · [Architecture](docs/ARCHITECTURE.md) · [Security model](docs/SECURITY.md)
- [Contributing](CONTRIBUTING.md) · [Testing](docs/QA.md) · [Releases](docs/MAINTAINING.md) · [Changelog](CHANGELOG.md) · [Roadmap](docs/ROADMAP.md)
- [Support](SUPPORT.md) · [Report a vulnerability privately](.github/SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [MIT license](LICENSE)
