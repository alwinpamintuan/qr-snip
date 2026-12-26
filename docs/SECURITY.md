# Security model and assessment

## Security posture

QR Snip treats both the host page and every decoded QR payload as untrusted. It is a local viewing tool, not a trust signal. A successful decode means only that pixels formed a valid QR code; it says nothing about the safety of the destination.

The default behavior is deliberately preview-first:

1. QR Snip decodes the selected pixels.
2. It renders the preview as text, masks link credentials and Wi-Fi passwords, and limits the displayed length.
3. It never navigates automatically.
4. The user must explicitly choose Open.
5. Links with suspicious signals show a warning summary and expandable findings in the first preview and use an explicit “Open anyway” action.
6. The background checks the sender and validates the destination again before creating a tab.

## Current controls

### Least privilege

Only `activeTab`, `scripting`, and `storage` are declared. Local storage contains one versioned settings record for theme, accent, behavior after copying and opening, expanded details, confirmation and decoder diagnostics. It never contains page-derived data. Firefox declares `none` for data collection. The extension requests no persistent host access, browsing history, tab metadata, clipboard or download permissions. Page access starts with the toolbar or shortcut gesture and ends with the browser's `activeTab` lifetime.

### Local-only processing

The browser generates the screenshot, the content script extracts only the bounded selected crop, and an inline worker runs `jsQR` over a transferred RGBA buffer. If page policy blocks that worker, supported browsers may use their local native QR detector over the same bounded pixels. Product runtime code makes no network request. Screenshots and decoded payloads are not persisted. Opt-in decoder diagnostics display elapsed time, pixel dimensions, and the exact attempted crop in memory. Closing the overlay aborts decoding, terminates the worker, removes DOM nodes, and releases screenshot, canvas, preview, and application references.

### Safe rendering

Decoded values are written with `textContent`, never interpreted as HTML. The screenshot is used only as an image data URL and canvas source. Page styles are isolated from the overlay by a closed Shadow Root.

### Navigation allow list

Only these protocols can be handed to the browser:

- `https:`
- `http:`
- `mailto:`
- `tel:`

The [destination parser](../src/core/result.ts) requires explicit `http://` or `https://` web addresses. Navigation candidates with internal control characters or bidirectional formatting controls stay copy-only. A plain email address or a phone number with at least seven digits can become an explicit mail or telephone link during interpretation. The background requires an explicit allowed scheme and runs the parser again. Other schemes such as `javascript:`, `data:` and `file:` remain plain text.

Wi-Fi, vCard, calendar and geo interpreters produce local summaries. They never connect, import, download or navigate. Recognized Wi-Fi password fields remain masked until the user chooses to reveal them. The user can copy the password independently. The [privacy guide](../PRIVACY.md) describes how explicit actions transfer data to other apps.

### Suspicious-link confirmation

HTTP(S) links are assessed for understandable, deterministic warning signals:

- unencrypted HTTP;
- embedded username/password fields;
- punycode/internationalized domain encoding;
- direct IP-address destinations;
- localhost and its subdomains, `.local`, loopback, link-local, private IPv4, IPv4-mapped IPv6 and unique local IPv6 destinations, and
- explicit non-default ports.

These heuristics do not claim to detect phishing. They add understandable context around common ambiguity and local-network risks. A warned destination immediately shows the hostname, a masked address, a summary of the main concerns and an explicit **Open anyway** action. Expand the findings for the full list and any differing normalized destination. Copy and Open preserve embedded credentials.

## Threat analysis

| Threat | Impact | Existing mitigation | Residual risk / next step |
| --- | --- | --- | --- |
| Malicious QR opens phishing or malware | User leaves trusted context | Preview; no automatic open; warning heuristics; explicit click | Safe-looking HTTPS can still be malicious. |
| `javascript:` or `data:` execution | Code execution/navigation | Protocol allow list in two runtime boundaries | Maintain regression tests for encoded/mixed-case variants. |
| QR payload injects HTML | UI/script injection | All untrusted values use `textContent` | Add DOM-focused tests before any rich preview renderer. |
| QR points to router/admin/private service | CSRF-like or network probing after navigation | Local/private targets receive an inline warning and explicit “Open anyway” action | Navigation itself can still make a GET request. Never prefetch destination metadata. |
| Internationalized-domain homograph | Credential theft | Punycode warning and exact destination preview | Consider showing both Unicode and ASCII domain forms with a vetted library. |
| Host page imitates QR Snip | User confusion | QR Snip asks for no credentials and keeps a consistent toolbar-initiated flow | Page overlays cannot be made impossible. Store copy should tell users the extension never asks them to sign in. |
| Host page interferes with overlay | Incorrect selection or spoofing | Isolated content world, closed Shadow Root, frozen captured image, maximum z-index | Browser/page accessibility layers may still conflict; test hostile CSS/DOM mutation fixtures. |
| Screenshot contains sensitive data | Privacy exposure | In-memory only; no logs/storage/network; explicit activation; bounded crop; diagnostic preview is opt-in | Other extensions or a compromised browser are outside this boundary. Continue profiling data lifetime and heap cleanup. |
| Oversized 4K/high-DPI image causes memory pressure | Tab instability | Visible viewport only; selected-crop canvas; 4,096-dimension and 4,000,000-pixel decode limits; worker cancellation | The full captured PNG remains in memory while the overlay is open. Profile representative high-DPI screens before each major release. |
| Message spoofing by another extension/page | Unauthorized navigation | Check the extension ID, tab, top frame, message shape and destination before opening. | External messaging remains disabled. |
| Page change during startup | Stale frame | Check active status, window and URL on both sides of capture. Require a single-use invocation ID from the current document. | Browser tab checks and window capture are separate operations. They cannot detect every transient switch. |
| Dependency compromise | Build/runtime compromise | Small runtime dependency set, frozen lockfile installs, production audit, pinned CI runtime, CycloneDX SBOM, and SHA-256 checksums with GitHub attestations where supported | Registry advisories and build-platform trust remain external dependencies; inspect lockfile and attestation changes. |
| Clipboard fallback exposes a value | Sensitive payload exposure | Prefer Clipboard API; fallback textarea is appended inside the closed Shadow Root and immediately removed | Browser or accessibility tooling may still observe clipboard operations. Keep copying user-triggered and never copy automatically. |

## Important design prohibitions

Developers must not:

- automatically navigate after decoding;
- fetch a URL for title, favicon, redirect, reputation, or preview without separate informed consent;
- send screenshots or payloads to analytics, crash reporting, logs, or AI services;
- add `<all_urls>` merely to avoid explicit activation;
- render decoded HTML, SVG, Markdown, or data URLs as active content;
- treat HTTPS or the absence of warnings as proof of safety;
- hide, truncate, or visually de-emphasize the actual destination host;
- persist scan history by default; or
- weaken background validation because the content layer already validates.

## Security review checklist

Before every store release:

1. Run `pnpm release:verify` and inspect both generated manifests and store archives for permissions, content scripts, web-accessible resources, externally connectable endpoints, development files, and secret-like material.
2. Search runtime bundles for `fetch`, XHR, WebSocket, analytics SDKs, and remote URLs.
3. Fuzz result interpretation with mixed case, whitespace, control characters, long inputs, encoded URLs, Unicode domains, IPv4 variants, IPv6, malformed mail/tel values, and malformed structured payloads.
4. Confirm every navigation passes through `isAllowedOpenUrl` in the background.
5. Confirm no code path opens a result during decode or initial preview render.
6. Review dependencies and inspect every lockfile change; record why each runtime dependency is necessary.
7. Test restricted browser pages and confirm errors disclose no page data.
8. Verify source maps and logs do not embed screenshots or fixture secrets.
9. Re-run content-security-policy and store-policy checks for both packages.
10. Record findings, accepted residual risk, reviewer, commit, and artifact hashes.

## Reporting vulnerabilities

Use the repository host's private security-advisory channel when available. If no private channel is published, request a private contact without disclosing exploit details or decoded real-world data in a public issue.

Reports should include the affected version or commit, browser and operating-system versions, synthetic reproduction steps, impact, and whether the behavior requires explicit user activation. Do not attach sensitive screenshots or payloads; reproduce the issue with a synthetic QR fixture whenever possible.
