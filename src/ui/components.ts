import { createIcon, type IconName } from './icons';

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
