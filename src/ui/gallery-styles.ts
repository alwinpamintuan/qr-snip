export const GALLERY_STYLES = `
  body {
    margin: auto; max-width: 880px; padding: 32px 16px;
    background: var(--qr-surface); color: var(--qr-on-surface);
  }
  h1 { margin: 0; font-size: 30px; font-weight: 600; letter-spacing: -.03em; }
  p { color: var(--qr-on-surface-variant); }
  main { display: grid; gap: 24px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); margin-top: 32px; }
  :root[data-viewport="narrow"] body { max-width: 375px; }
`;
