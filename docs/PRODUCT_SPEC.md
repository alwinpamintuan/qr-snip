# Scanner behavior

## Capture

The toolbar button and assigned shortcut start one scan in the active tab. The visible viewport freezes. Repeat activations preserve the current selection, decode or result. Escape dismisses the scanner and restores focus. A temporary badge explains failures on restricted pages.

Drag around one QR code with a little space on every side. Press **K** or choose **Select with keyboard** to start a centered selection. The arrows move it, Shift resizes it, Alt increases the step and Enter scans.

## Review

- A successful scan shows a result beside the selection. **Scan again** reuses the same frozen image.
- A missed code leaves selection available immediately. Oversize or unreadable captures show recovery instructions.
- Links emphasize the parsed hostname. Details expose destination components. Findings explain HTTP, credentials, internationalized domains, IP addresses, local networks and unusual ports.
- Credential-bearing links hide sign-in details in the preview. Flagged destinations emphasize **Close** and require an explicit **Open anyway** action.
- Wi-Fi, contact, event and location results show local summaries. Wi-Fi passwords have separate reveal and copy controls. Unsupported content is copy-only.
- Copy uses the full value even if the preview is shortened or masked. Only validated HTTP, HTTPS, mail and telephone destinations can open. The extension never visits a destination during review.

## Preferences

Settings use the system theme and Graphite by default. The preview uses bundled sample data. Users can change theme and accent, expand details and request confirmation before opening. Diagnostics are off by default and show the selected crop and timing locally when enabled.

The scanner closes after a successful copy or open. Each action has its own **Stay open** preference. Copy also offers **Scan again** on the frozen image. Cancelling confirmation or encountering an error keeps the result available.

See [Design system](DESIGN_SYSTEM.md) for visual states, [Architecture](ARCHITECTURE.md) for data handling and [QA](QA.md) for test coverage.
