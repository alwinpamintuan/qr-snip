# QR Snip

[![CI](https://github.com/alwinpamintuan/qr-snip/actions/workflows/ci.yml/badge.svg)](https://github.com/alwinpamintuan/qr-snip/actions/workflows/ci.yml) · [Try the demo](https://alwinpamintuan.github.io/qr-snip/) · [Download builds](https://alwinpamintuan.github.io/qr-snip/releases.html) · [Privacy](PRIVACY.md) · [Get help](SUPPORT.md)

**Scan a QR code already on your screen.** Click QR Snip, draw a box around the code and review what it contains. Decoding runs in your browser, even offline. You decide whether to copy the result or open a link.

![QR Snip in Chromium showing the selected sample code, example.com address and Scan again, Copy and Open link controls](docs/assets/sample-scan.png)

## Install

Choose a browser ZIP on the [Releases page](https://alwinpamintuan.github.io/qr-snip/releases.html) or in [GitHub Releases](https://github.com/alwinpamintuan/qr-snip/releases). Compare the file’s SHA-256 hash with the matching line in `SHA256SUMS.txt`. These unsigned builds require manual installation.

| Browser | Steps |
| --- | --- |
| Chrome, Edge or Brave | Extract the ZIP ending in `-chrome-mv3.zip`. Open `chrome://extensions`, `edge://extensions` or `brave://extensions`. Enable **Developer mode**, choose **Load unpacked** and select the folder containing `manifest.json`. Pin QR Snip to the toolbar. |
| Firefox 140+ on desktop | Keep the ZIP ending in `-firefox-mv3.zip` compressed. Open `about:debugging`, select **This Firefox**, choose **Load Temporary Add-on** and select the ZIP. Repeat after restarting Firefox. |

## Try a scan

1. **Freeze the tab.** Click the toolbar icon or press **Ctrl+Shift+Q** (**Command+Shift+Q** on macOS). If the shortcut is unavailable, check the assignment in QR Snip Settings.
2. **Select one code.** Try the code in the screenshot above. Drag around the entire square with a little space on each side. If the scan misses, draw a new box on the same frame.
3. **Review the result.** The sample should show `example.com`. Expand **Details** to inspect the destination. Choose **Copy**, **Open link** or **Scan again**. Press **Esc** to dismiss.

Keyboard only? Press **K** after activation. Use the arrows to move the box, **Shift + arrows** to resize and **Alt + arrows** for larger steps. Press **Enter** to scan.

Activating again keeps your selection or result. To capture a new frame, close the scanner first. A successful copy or open closes it by default. In Settings, choose **Stay open** for either action or **Scan again** after copying. You can also change the theme, expand details by default, require confirmation or enable local crop diagnostics.

## What can I scan?

| Contents | What you can do |
| --- | --- |
| HTTP or HTTPS link | Inspect the hostname, address and warnings. Copy or open the link. |
| Email address or phone number | Copy it or hand it to a configured app. |
| Wi-Fi credentials | Inspect the network, reveal or copy the password, or copy the whole value. |
| Contact, calendar event or location | Read a summary and copy the original data. |
| Text or unsupported protocol | Review and copy the text. |

**Check the hostname before opening.** QR Snip flags HTTP, embedded credentials, internationalized domains, IP addresses, local network destinations and unusual ports. A link can still be unsafe without warnings. **Copy** includes the full value, even when the preview is shortened or masked. Opening a link preserves embedded credentials.

## What stays on my device?

QR Snip captures the **whole visible tab** after you activate it. It tries the selected area first and can retry with a small margin. It keeps the frame in memory for rescans, saves only preferences and makes no remote lookups. Copying hands data to your clipboard. Opening a destination hands it to the browser or another app.

The only permissions are `activeTab` for temporary access, `scripting` for the on-demand overlay and `storage` for settings. Read the [privacy guide](PRIVACY.md) and [security model](docs/SECURITY.md).

## When a scan misses

- Zoom in on small codes. Pause video on a sharp frame. Keep other codes outside the box.
- Browser settings and extension stores can block capture. Hover over the toolbar warning for guidance. Protected video can appear blank.
- **Tested** designs include square modules, inverted and high-contrast colors, 90° rotation, blur, resampling and partial occlusion. The [fixture corpus](tests/fixture-corpus.test.ts) covers QR versions 1, 5, 10, 20 and 40, all four error correction levels and screen composites up to 4K.
- **Best effort** includes logos, gradients, rounded or dotted modules, transparency, skew and heavy compression. **Unsupported** formats include Micro QR, rMQR, Data Matrix, Aztec, PDF417 and linear barcodes.

## Build from source

Use the Node.js version in [`.node-version`](.node-version) and pnpm version in [`package.json`](package.json).

```sh
pnpm install --frozen-lockfile
pnpm build:all
```

Load `.output/chrome-mv3/` unpacked or select `.output/firefox-mv3/manifest.json` as a temporary add-on. For live development, run `pnpm dev` or `pnpm dev:firefox`.

```sh
pnpm check
pnpm exec playwright install chromium firefox
pnpm check:full
```

The full suite checks types, units, locales, QR fixtures, both production builds, permissions, bundle sizes, Firefox lint and browser flows. Playwright loads the extension in Chromium and runs the scanner harness in both engines.

- [Contributing](CONTRIBUTING.md) · [Agent instructions](AGENTS.md) · [Testing](docs/QA.md) · [Release process](docs/MAINTAINING.md)
- [Scanner behavior](docs/PRODUCT_SPEC.md) · [Architecture](docs/ARCHITECTURE.md) · [Design system](docs/DESIGN_SYSTEM.md) · [Roadmap](docs/ROADMAP.md)
- [Changelog](CHANGELOG.md) · [Report a vulnerability privately](.github/SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [MIT license](LICENSE)
