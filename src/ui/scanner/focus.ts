import type { Overlay } from './overlay';

export function containFocusAndScroll({ surface, card, root }: Overlay, signal: AbortSignal): void {
  surface.addEventListener('keydown', onSurfaceKey, { signal });
  surface.addEventListener('wheel', onWheel, { passive: false, signal });

  function canScroll(target: EventTarget | null): boolean {
    if (!(target instanceof Element) || !card.contains(target)) return false;
    const value = target.closest('.result-value');
    return Boolean(value && value.scrollHeight > value.clientHeight)
      || card.scrollHeight > card.clientHeight;
  }

  function onWheel(event: WheelEvent): void {
    if (event.ctrlKey) return;
    event.stopPropagation();
    if (!canScroll(event.target)) event.preventDefault();
  }

  function onSurfaceKey(event: KeyboardEvent): void {
    if ([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === ' ' && event.target instanceof Element && event.target.closest('button, summary')) return;
      event.stopPropagation();
      if (!canScroll(event.target)) event.preventDefault();
      return;
    }
    if (event.key !== 'Tab') return;
    const container = card.hidden || card.inert ? surface : card;
    const controls = [...container.querySelectorAll<HTMLElement>('button:not(:disabled), summary, [tabindex="0"]')]
      .filter((item) => !item.closest('[inert]') && item.getClientRects().length > 0);
    if (controls.length === 0) {
      event.preventDefault();
      return;
    }
    const first = controls[0]!;
    const last = controls[controls.length - 1]!;
    const active = root.activeElement;
    if (event.shiftKey && (active === first || active === container)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }
}
