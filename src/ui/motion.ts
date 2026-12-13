const active = new WeakMap<Element, Animation>();

export function trackInput(surface: HTMLElement): void {
  surface.addEventListener('pointerdown', () => { surface.dataset.input = 'pointer'; }, true);
  surface.addEventListener('keydown', () => { surface.dataset.input = 'keyboard'; }, true);
}

function pointerTiming(element: Element, token: '--qr-exit' | '--qr-fast' | '--qr-enter') {
  if (!element.closest('[data-input="pointer"]') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const styles = getComputedStyle(element);
  return {
    duration: Number.parseFloat(styles.getPropertyValue(token)),
    easing: styles.getPropertyValue('--qr-ease').trim(),
  };
}

export function fadeOut(element: HTMLElement): Animation | undefined {
  if (document.hidden) return;
  const timing = pointerTiming(element, '--qr-exit');
  if (timing) return element.animate([{ opacity: 0 }], { ...timing, fill: 'forwards' });
}

function play(element: Element, frames: Keyframe[], timing: KeyframeAnimationOptions): void {
  const animation = element.animate(frames, timing);
  active.set(element, animation);
  animation.onfinish = () => {
    if (active.get(element) === animation) active.delete(element);
  };
}

/** Sample the current height before cancelling so a second click reverses in place. */
export function resizeDisclosure(panel: HTMLElement, update: () => void): void {
  const timing = pointerTiming(panel, '--qr-enter');
  const from = timing && panel.offsetHeight;
  active.get(panel)?.cancel();
  active.delete(panel);
  update();
  if (!timing || from === undefined) return;
  const to = panel.offsetHeight;
  if (from === to || Math.max(from, to) > innerHeight) return;
  play(panel, [{ height: from + 'px' }, { height: to + 'px' }], timing);
}

/** Use a separate translate so a floating element keeps its existing positioning transform. */
export function reveal(element: Element): void {
  active.get(element)?.cancel();
  active.delete(element);
  const timing = pointerTiming(element, '--qr-fast');
  if (!timing) return;
  play(element, [
    { opacity: 0, translate: '0 -3px' },
    { opacity: 1, translate: '0 0' },
  ], timing);
}
