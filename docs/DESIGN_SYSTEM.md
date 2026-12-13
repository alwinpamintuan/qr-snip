# QR Snip design system

The scanner and settings preview share `src/ui/result-card.ts`, `src/ui/snipper-styles.ts` and the semantic roles in `src/ui/theme-tokens.ts`. The preview uses bundled sample assets and stays inert. The system font stack and locally bundled Lucide icons require no network requests.

## Hierarchy

- During selection, keep the captured pixels sharp and the rest of the page dimmed. Hide the instruction bar during pointer drag and results. Keep keyboard guidance and geometry announcements during keyboard selection.
- Anchor the 416 px result beside the selection with a 24 px gap. Try right, then left, then the vertical side with more space before centering. Preserve the initial top edge during expansion when there is room.
- Lead with the ASCII hostname. Use the next row for the address and details disclosure. Ordinary long links show two lines until focused or expanded. Preserve the complete value for copying. Flagged addresses stay masked and scrollable.
- Give structured codes a type heading, labeled fields and a disclosure for the scanned value. Confirm successful copies on the originating control when the result stays open.
- Graphite uses white selection corners with a dark edge and a solid, high-contrast primary action. Keep surfaces neutral. Optional blue, violet, mint and peach accents apply to the frame and primary action. Offer system, light and dark themes.
- Pair amber with a warning icon and explanation. Mask embedded credentials. Make Close the filled action and keep Open anyway secondary.
- Keep the capture aligned to the viewport, including scrollbar gutters. Use a single image and a steady shade around the selection. Reveal the shade and toolbar over 125 ms once the image is decoded.
- Show progress inside the selection after 160 ms. Pointer results enter from the selection over 160 ms. Use 120 ms for control feedback and 100 ms for dismissal. A new drag can interrupt the return to selection.
- Preserve visible focus and high-contrast boundaries. Keep pointer geometry, keyboard actions and Escape immediate. Use a static progress indicator for reduced motion.

## First run and preferences

First run pairs the actual shortcut and instructions with the same example used in Settings. The two views share one preview. Settings reuses the existing card for theme and accent updates. Keep save feedback outside the form so changes never shift a control under the pointer.

## Visual gallery

Build the extension and open `gallery.html`. Query parameters make deterministic visual-regression states available without changing application state:

- `?theme=light` or `?theme=dark`
- `?contrast=more`
- `?viewport=narrow`
- `?scale=2`
- `?dir=rtl`

The gallery shows ordinary and flagged links in collapsed and expanded states using the production result renderer. Browser tests attach snapshots for light, dark, increased contrast, narrow and 200% body text.
