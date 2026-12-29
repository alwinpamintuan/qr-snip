# QR Snip privacy

QR Snip scans the visible part of the tab you activate. The extension has no account, analytics service, scan history or remote QR decoder.

## During a scan

1. Clicking the toolbar button or using its shortcut asks the browser for an image of the **whole visible tab**. That image can include sensitive content outside the code. The scanner displays it as a frozen frame.
2. QR Snip decodes your selection locally. If the first attempt fails, it can try a slightly larger area around the selection to recover a clipped edge. The browser's built-in detector may be used if the bundled worker fails.
3. The frame stays available for another selection until you close the scanner or leave the page. Optional diagnostics display the attempted crop, dimensions and time. Closing the scanner releases the extension's references to the image and result.

QR Snip makes no network request to inspect a destination. It stores only preferences in the browser's local extension storage. **Restore defaults** in Settings resets them.

## When you choose an action

- **Copy** puts the full decoded value on the system clipboard, including credentials masked in the preview. **Copy password** puts just the Wi-Fi password there. Your operating system or clipboard manager may keep or sync copies.
- **Open** and **Open anyway** pass the reviewed destination to the browser or configured app. That action can contact a website or start a mail or phone app. A web address may include sign-in information or tracking parameters.
- **Scan again** reuses the current frame. Close the scanner and activate it again for a fresh image.

## Website demo

The website scans bundled examples or an image you deliberately choose, paste or drop. It uses an in-memory image and a local decoder. No scan data is uploaded or saved. **Clear image**, Escape, choosing an example or leaving the page releases the image and result. Copy and Open work as described above.

The site checks your browser type locally to suggest a package. It keeps only your selected theme and accent in session storage for the current tab. These settings are separate from the extension’s preferences.

## Permissions

| Permission | Use |
| --- | --- |
| `activeTab` | Access the tab you activate and capture its visible area |
| `scripting` | Inject the scanner into the top frame on demand |
| `storage` | Save local settings such as theme, confirmation and diagnostics |

The extension requests no persistent access to websites. For implementation details, see the [security model](docs/SECURITY.md). Report privacy problems through the [private reporting process](.github/SECURITY.md) using synthetic examples.
