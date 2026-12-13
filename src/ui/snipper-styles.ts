import { themeStyles } from './theme-tokens';

export const SNIPPER_STYLES = `
  :host { all: initial; }
  ${themeStyles(':host')}
  :host {
    --ink: var(--qr-on-surface);
    --muted: var(--qr-on-surface-variant);
    --result-width: 416px;
    --accent: var(--ink);
    --line: color-mix(in srgb, var(--ink) 13%, transparent);
    --soft: color-mix(in srgb, var(--ink) 7%, transparent);
    --edge: light-dark(#0000001f, #ffffff2b);
    --glass: color-mix(in srgb, var(--qr-surface) 96%, transparent);
  }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  .qr-snip-app {
    position: absolute; overflow: hidden; cursor: crosshair; touch-action: none;
    font: 14px/1.45 var(--qr-typography-font-family); color: var(--ink);
    user-select: none; outline: 0; isolation: isolate; overscroll-behavior: contain;
  }
  .preparing { visibility: hidden; }
  .snapshot, .scrim { position: absolute; inset: 0; pointer-events: none; }
  .snapshot { width: 100%; height: 100%; max-width: none; }
  .scrim { --shade: #0005; overflow: clip; }
  .scrim:not(:has(.visible)) { background: var(--shade); }
  .scrim .selection.visible { box-shadow: 0 0 0 1px #fff9, 0 0 0 100vmax var(--shade); }
  .has-result { cursor: default; touch-action: auto; }
  .has-warning { --accent: var(--qr-warning); --frame: #f5bd72; }
  .selection {
    display: none; position: absolute; pointer-events: none; border-radius: 5px;
  }
  .selection.visible { display: block; }
  .has-result .selection { box-shadow: 0 2px 10px #0002; }
  .corner {
    position: absolute; width: 18px; height: 18px; color: var(--frame);
    border: 3px solid; border-bottom: none; border-right: none; border-radius: 10px 0 0 0;
    filter: drop-shadow(0 0 1px #000b) drop-shadow(0 1px 2px #0004);
  }
  .corner::before, .corner::after {
    content: ""; position: absolute; width: 3px; height: 3px; background: currentColor; border-radius: 50%;
  }
  .corner::before { right: -1px; top: -3px; }
  .corner::after { bottom: -1px; left: -3px; }
  .tl { top: -6px; left: -6px; }
  .tr { top: -6px; right: -6px; transform: rotate(90deg); }
  .bl { bottom: -6px; left: -6px; transform: rotate(-90deg); }
  .br { bottom: -6px; right: -6px; transform: rotate(180deg); }
  .is-busy { cursor: progress; }
  .is-busy .selection::after {
    content: ""; position: absolute; inset: 0; border-top: 2px solid var(--frame); opacity: 0;
    animation: qr-selection-scan .8s ease-in-out .16s infinite alternate;
  }
  @keyframes qr-selection-scan {
    from { opacity: 1; transform: translateY(0); }
    to { opacity: 1; transform: translateY(100%); }
  }
  .top-bar, .result-card, .toast {
    position: absolute; color: var(--ink);
    background: var(--glass); backdrop-filter: blur(20px); border: 1px solid var(--edge);
    box-shadow: 0 8px 28px #0002, 0 2px 6px #0001; cursor: default;
  }
  .top-bar, .toast {
    left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100% - 24px);
    display: flex; align-items: center; gap: 6px; border-radius: 15px; padding: 3px 4px 3px 16px;
    overflow-wrap: anywhere;
  }
  .top-bar { top: 18px; z-index: 1; }
  .toolbar-below .top-bar { top: auto; bottom: 18px; }
  .top-bar[inert] { pointer-events: none; opacity: 0; }
  .preparing :is(.scrim, .top-bar) { opacity: 0; }
  .instruction { padding-block: 4px; margin-inline-end: 6px; }
  .instruction strong { font-weight: 600; }
  .instruction span { display: block; font-size: 13px; color: var(--muted); }
  .instruction:not(.compact) { max-width: 340px; text-wrap: pretty; }
  .instruction.compact span, .toast:not(.visible), .visually-hidden, .copy-fallback {
    position: fixed; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%);
  }
  .toast { bottom: 24px; padding: 12px 18px; pointer-events: none; }
  .toast.visible { z-index: 2; }
  .toolbar-below .toast { top: 20px; bottom: auto; }
  button, summary {
    display: inline-flex; align-items: center; justify-content: center; gap: 7px;
    font: inherit; font-weight: 600; cursor: pointer; background: transparent; border: 0;
    color: inherit; min-height: 38px; border-radius: 9px; max-width: 100%;
    overflow-wrap: anywhere; user-select: none; padding: 0 14px;
  }
  :is(button, summary, .result-value):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  svg { width: 17px; height: 17px; flex: none; }
  .icon-button, .secret-action, .keyboard-action {
    padding: 0; width: 38px; min-height: 38px; flex: none; color: var(--muted); border-radius: 50%;
  }
  .keyboard-action { padding: 0 9px; width: auto; border-radius: 16px; gap: 8px; }
  .keyboard-action svg { width: 20px; height: 20px; }
  .top-bar .icon-button { position: relative; }
  .top-bar .icon-button::before {
    content: ""; position: absolute; inset-inline-start: -4px; height: 18px; border-inline-start: 1px solid var(--line);
  }
  kbd {
    padding: 0 5px; font: 600 12px/1.5 var(--qr-typography-font-family); background: var(--soft);
    border: 1px solid var(--line); border-radius: 5px;
  }
  .tonal { background: var(--soft); }
  .filled { background: var(--fill); color: var(--qr-on-primary); padding-inline: 15px; }
  .warning .filled { background: var(--qr-primary); }
  .copied { color: var(--ink); }
  .result-card {
    width: min(var(--result-width), calc(100vw - 24px)); max-height: calc(100dvh - 24px); overflow: auto;
    overscroll-behavior: contain; padding: 18px; border-radius: 16px;
    overflow-wrap: anywhere; touch-action: auto; user-select: text; outline: none;
  }
  @media (prefers-reduced-motion: no-preference) {
    .qr-snip-app:not([data-input=keyboard]) .scrim { transition: opacity var(--qr-reveal) var(--qr-ease); }
    .qr-snip-app:not([data-input=keyboard]) .top-bar {
      transition: opacity var(--qr-reveal) var(--qr-ease), translate var(--qr-reveal) var(--qr-ease);
    }
    .preparing .top-bar, [data-input=pointer] .top-bar[inert] { translate: 0 -4px; }
    @starting-style {
      .scrim, .top-bar { opacity: 0; }
      .top-bar { translate: 0 -4px; }
    }
    .pointer .result-card { animation: qr-result-in var(--qr-enter) var(--qr-ease); }
    [data-input=pointer] :is(button, summary, [aria-expanded] svg, summary svg) {
      transition: transform var(--qr-fast) var(--qr-ease), opacity var(--qr-fast) var(--qr-ease);
    }
    [data-input=pointer] button:active { transform: scale(.97); transition-duration: var(--qr-exit); }
  }
  @keyframes qr-result-in { from { opacity: 0; transform: scale(.97); } }
  .icon-button[data-action=dismiss] { position: absolute; inset-inline-end: 10px; top: 10px; }
  .icon-button[data-action=dismiss] svg { width: 19px; height: 19px; }
  .result-title { margin: 0; margin-inline-end: 32px; font-size: 21px; line-height: 1.25; font-weight: 600; letter-spacing: -.02em; }
  [dir=rtl] .result-title[dir=ltr] { margin-left: 32px; margin-right: 0; }
  .result-subtitle { margin: 9px 0 0; }
  .address-row { display: flex; align-items: flex-start; gap: 12px; margin-top: 6px; }
  .result-value {
    flex: 1; min-width: 0; color: var(--muted); font-size: 14px; line-height: 1.45;
    white-space: pre-wrap; max-height: 24vh; overflow: auto; cursor: text; unicode-bidi: isolate;
  }
  .address-row button, .raw-data summary {
    color: var(--accent); padding: 0 4px; font-weight: 600; min-height: 34px;
    margin-block: -6px; gap: 4px; font-size: 13px; border-radius: 8px;
  }
  .address-row button { max-width: 43%; }
  .address-row:has([aria-expanded=true]) .result-value { max-height: none; overflow: visible; }
  .result-card:not(.warning) .address-row:has([aria-expanded=false]) .result-value:not(:focus) {
    display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
  }
  .address-row svg, summary svg { width: 15px; }
  [aria-expanded=true] svg, details[open] summary svg { transform: rotate(180deg); }
  .warning-heading {
    display: flex; align-items: center; gap: 7px; margin: 1px 0 10px;
    color: var(--accent); font-weight: 600;
  }
  .warning-summary { margin: 12px 0 0; text-wrap: balance; }
  .result-card:has(.address-row [aria-expanded=true]) .warning-summary { display: none; }
  .review-panel { display: flow-root; overflow: clip; }
  .security-review { font-size: 14px; margin-top: 12px; }
  .risk-list { padding-inline-start: 19px; margin: 10px 0; }
  li { margin: 5px 0; }
  li::marker { color: var(--accent); }
  .disclaimer { margin: 8px 0 0; color: var(--muted); font-size: 13px; }
  .result-actions {
    margin-top: 20px;
    display: flex; gap: 8px; align-items: center; justify-content: end; flex-wrap: wrap;
  }
  .result-actions > :first-child { margin-inline-end: auto; }
  .result-actions .text { padding-inline: 8px; }
  .result-actions .text:first-child { margin-inline-start: -8px; color: var(--muted); }
  .result-actions .tonal { min-width: 94px; }
  .result-summary { margin: 14px 0 10px; background: var(--soft); border-radius: 13px; padding: 6px 12px; }
  .result-summary > div { display: grid; grid-template-columns: minmax(74px, 1fr) 2.5fr; align-items: baseline; gap: 8px; padding-block: 6px; }
  .result-summary > div:has(.secret-field) { align-items: center; border-top: 1px solid var(--line); margin-top: 4px; padding-bottom: 0; }
  dt, figcaption { color: var(--muted); font-size: 13px; }
  dd { margin: 0; min-width: 0; unicode-bidi: isolate; }
  .security-review dd { direction: ltr; white-space: pre-wrap; }
  .secret-field { display: flex; align-items: center; flex-wrap: wrap; }
  .secret-value { flex: 1 1 70px; }
  .raw-data summary { margin-top: -3px; }
  .raw-data .result-value { font: 13px/1.5 ui-monospace, monospace; }
  .decoder-diagnostics { margin: 12px 0; }
  .decoder-preview { display: block; max-width: 100%; max-height: 32vh; margin: auto; object-fit: contain; }
  @media (hover:hover) and (pointer:fine) {
    button:not(.filled):not(.tonal):hover, summary:hover { background-color: var(--soft); }
    .tonal:hover { background-color: var(--line); }
    .filled:hover { opacity: .9; }
  }
  @media(max-width: 440px) {
    .result-card { padding: 15px; }
    .result-actions { gap: 6px; }
    .result-actions button { padding-inline: 10px; }
    .result-actions .tonal { min-width: 0; }
    .result-actions:has([data-action=rescan]) [data-action=copy] span { display: none; }
    .result-actions:has([data-action=rescan]) [data-action=copy] { width: 40px; }
    .result-actions:has([data-action=rescan]) .text { padding-inline: 4px; }
    .keyboard-action { padding-inline: 6px; }
  }
  @media(max-width: 365px) {
    .result-actions > .text:first-child, .result-actions > strong { flex-basis: 100%; margin: 0; }
    .result-actions:not(:has([data-action=rescan])) > :is(.tonal,.filled) { flex: 1; }
    .keyboard-shortcut { display: none; }
    .address-row { flex-wrap: wrap; }
    .address-row:has(button) .result-value { flex-basis: 100%; }
    .address-row button { max-width: none; }
  }
  @media (pointer:coarse) {
    button, .icon-button, .secret-action, .keyboard-action { min-height: 44px; min-width: 44px; }
  }
  @media(prefers-reduced-motion: reduce) {
    *, *::after { animation-iteration-count: 1 !important; animation-duration: .001s !important; transition: none !important; }
    button:active { transform: none; }
    .is-busy .selection::after { animation: none; opacity: 1; }
  }
  @media(prefers-contrast: more), (forced-colors: active) {
    .result-card, .top-bar, .toast { background: var(--qr-surface); border: 2px solid currentColor; }
    button { border: 1px solid currentColor; }
  }
`;
