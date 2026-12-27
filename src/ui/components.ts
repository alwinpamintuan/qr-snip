import close from 'lucide-static/icons/x.svg?raw';
import check from 'lucide-static/icons/check.svg?raw';
import warning from 'lucide-static/icons/triangle-alert.svg?raw';
import copy from 'lucide-static/icons/copy.svg?raw';
import open from 'lucide-static/icons/arrow-up-right.svg?raw';
import refresh from 'lucide-static/icons/scan.svg?raw';
import keyboard from 'lucide-static/icons/keyboard.svg?raw';
import visibility from 'lucide-static/icons/eye.svg?raw';
import visibilityOff from 'lucide-static/icons/eye-off.svg?raw';
import down from 'lucide-static/icons/chevron-down.svg?raw';
import shield from 'lucide-static/icons/shield-check.svg?raw';

const icons = { close, check, warning, copy, open, refresh, keyboard, visibility, visibilityOff, down, shield };
export type IconName = keyof typeof icons;

export function createIcon(name: IconName): SVGSVGElement {
  // Parse only bundled local SVGs. Scanned values never reach this path.
  const icon = new DOMParser().parseFromString(icons[name], 'image/svg+xml');
  const svg = document.importNode(icon.querySelector('svg')!, true);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  return svg;
}

export type ButtonKind = 'filled' | 'tonal' | 'text';

export function createIconButton(label: string, icon: IconName, action: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button';
  button.dataset.action = action;
  button.setAttribute('aria-label', label);
  button.title = label;
  button.append(createIcon(icon));
  return button;
}

export function createActionButton(
  label: string,
  kind: ButtonKind,
  onSelect: () => void,
  icon?: IconName,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `action-button ${kind}`;
  if (icon && icon !== 'open') button.append(createIcon(icon));
  const text = document.createElement('span');
  text.textContent = label;
  button.append(text);
  if (icon === 'open') button.append(createIcon(icon));
  button.addEventListener('click', onSelect);
  return button;
}
