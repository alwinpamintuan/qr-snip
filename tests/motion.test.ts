import { afterEach, describe, expect, it, vi } from 'vitest';
import { reveal, trackInput } from '../src/ui/motion';

afterEach(() => vi.unstubAllGlobals());

function surface(reduced = false) {
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  vi.stubGlobal('getComputedStyle', () => ({
    getPropertyValue: (name: string) => name === '--qr-fast' ? '120ms' : 'ease-out',
  }));
  const dataset: DOMStringMap = {};
  const target = Object.assign(new EventTarget(), {
    dataset,
    animate: vi.fn(() => ({ cancel: vi.fn(), onfinish: null })),
    closest: () => dataset.input === 'pointer' ? {} : null,
  });
  const element = target as unknown as HTMLElement;
  trackInput(element);
  return { element, animate: target.animate };
}

describe('interaction feedback', () => {
  it('keeps initial render and keyboard actions immediate', () => {
    const { element, animate } = surface();
    reveal(element);
    element.dispatchEvent(new Event('pointerdown'));
    element.dispatchEvent(new Event('keydown'));
    reveal(element);
    expect(animate).not.toHaveBeenCalled();
  });

  it('skips movement for reduced motion', () => {
    const { element, animate } = surface(true);
    element.dispatchEvent(new Event('pointerdown'));
    reveal(element);
    expect(animate).not.toHaveBeenCalled();
  });

  it('uses short pointer feedback without overriding the positioning transform', () => {
    const { element, animate } = surface();
    element.dispatchEvent(new Event('pointerdown'));
    reveal(element);
    expect(animate).toHaveBeenCalledWith(
      [{ opacity: 0, translate: '0 -3px' }, { opacity: 1, translate: '0 0' }],
      { duration: 120, easing: 'ease-out' },
    );
  });

  it('cancels superseded feedback on the same element', () => {
    const { element, animate } = surface();
    element.dispatchEvent(new Event('pointerdown'));
    reveal(element);
    reveal(element);
    expect(animate.mock.results[0]!.value.cancel).toHaveBeenCalledOnce();
  });
});
