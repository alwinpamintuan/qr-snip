const active = new WeakMap<Element, Animation>();

export function trackInput(surface: HTMLElement): void {
  surface.addEventListener('pointerdown', () => { surface.dataset.input = 'pointer'; }, true);
  surface.addEventListener('keydown', () => { delete surface.dataset.input; }, true);
}

/** Use a separate translate so a floating element keeps its existing positioning transform. */
export function reveal(element: Element): void {
  active.get(element)?.cancel();
  active.delete(element);
  if (!element.closest('[data-input="pointer"]') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const styles = getComputedStyle(element);
  const animation = element.animate([
    { opacity: 0, translate: '0 -3px' },
    { opacity: 1, translate: '0 0' },
  ], {
    duration: Number.parseFloat(styles.getPropertyValue('--qr-fast')),
    easing: styles.getPropertyValue('--qr-ease').trim(),
  });
  active.set(element, animation);
  animation.onfinish = () => {
    if (active.get(element) === animation) active.delete(element);
  };
}
