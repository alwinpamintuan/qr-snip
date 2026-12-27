import { clampPoint, isUsableSelection, rectFromPoints, type Point, type SelectionRect } from '../../core/selection';

type Drag = {
  id: number;
  start: Point;
  end: Point;
  frame: number | undefined;
};

type GestureHandlers = {
  onStart(): boolean;
  onChange(rect: SelectionRect): void;
  onComplete(rect: SelectionRect): void;
  onInvalid(): void;
};

function position(event: PointerEvent): Point {
  return clampPoint({ x: event.clientX, y: event.clientY }, innerWidth, innerHeight);
}

export function bindSelectionGesture(surface: HTMLElement, signal: AbortSignal, handlers: GestureHandlers) {
  let drag: Drag | undefined;

  function cancel() {
    if (!drag) return;
    const { id, frame } = drag;
    drag = undefined;
    if (frame !== undefined) cancelAnimationFrame(frame);
    if (surface.hasPointerCapture(id)) surface.releasePointerCapture(id);
  }

  surface.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0) return;
    const origin = event.composedPath()[0];
    if (origin instanceof Element && origin.closest('button, .result-card')) return;
    if (!handlers.onStart()) return;
    const start = position(event);
    drag = { id: event.pointerId, start, end: start, frame: undefined };
    surface.setPointerCapture(drag.id);
    handlers.onChange(rectFromPoints(start, start));
  }, { signal });

  surface.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    drag.end = position(event);
    drag.frame ??= requestAnimationFrame(() => {
      if (!drag) return;
      drag.frame = undefined;
      handlers.onChange(rectFromPoints(drag.start, drag.end));
    });
  }, { signal });

  surface.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const rect = rectFromPoints(drag.start, position(event));
    cancel();
    handlers.onChange(rect);
    if (isUsableSelection(rect)) handlers.onComplete(rect);
    else handlers.onInvalid();
  }, { signal });

  function interrupt(event: PointerEvent) {
    if (drag?.id !== event.pointerId) return;
    cancel();
    handlers.onInvalid();
  }
  surface.addEventListener('pointercancel', interrupt, { signal });
  surface.addEventListener('lostpointercapture', interrupt, { signal });
  return cancel;
}
