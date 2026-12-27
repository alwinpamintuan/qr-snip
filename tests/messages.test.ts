import { describe, expect, it, vi } from 'vitest';
import { createCaptureReceiver } from '../src/application/capture-receiver';
import { acknowledgesCapture, isOpenResultMessage, isProbeContentMessage, isStartCaptureMessage } from '../src/core/messages';
import { DEFAULT_SETTINGS } from '../src/core/settings';

describe('runtime message guards', () => {
  it('matches only an affirmative response from the requested invocation', () => {
    const response = { invocationId: 'scan-1', started: true };
    expect(acknowledgesCapture(response, 'scan-1')).toBe(true);
    expect(acknowledgesCapture(response, 'scan-2')).toBe(false);
    expect(acknowledgesCapture({ ...response, started: false }, 'scan-1')).toBe(false);
    expect(acknowledgesCapture(undefined, 'scan-1')).toBe(false);
  });

  it('accepts one matching capture per idle probe and forgets pending probes on page hide', async () => {
    const app = { active: false, start: vi.fn() };
    const { receive, reset } = createCaptureReceiver(app);
    const probe = { type: 'PROBE_CONTENT', invocationId: 'next' };
    const capture = {
      type: 'START_CAPTURE', invocationId: 'next',
      screenshotUrl: 'data:image/png;base64,abc', settings: DEFAULT_SETTINGS,
    };
    expect(receive(capture)).toBeUndefined();
    expect(await receive(probe)).toBe('idle');
    reset();
    expect(receive(capture)).toBeUndefined();
    await receive({ ...probe, invocationId: 'old' });
    await receive(probe);
    expect(receive({ ...capture, invocationId: 'old' })).toBeUndefined();
    expect(await receive(capture)).toEqual({ started: true, invocationId: 'next' });
    expect(receive(capture)).toBeUndefined();
    app.active = true;
    expect(await receive(probe)).toBe('active');
    expect(receive(capture)).toBeUndefined();
    expect(app.start).toHaveBeenCalledOnce();
  });

  it('accepts only the internal content readiness probe', () => {
    expect(isProbeContentMessage({ type: 'PROBE_CONTENT', invocationId: 'scan-2' })).toBe(true);
    expect(isProbeContentMessage({ type: 'PROBE_CONTENT' })).toBe(false);
    expect(isProbeContentMessage({ type: 'PROBE_CONTENT', invocationId: '' })).toBe(false);
    expect(isProbeContentMessage({ type: 'START_CAPTURE' })).toBe(false);
  });

  it('requires an invocation ID and image data URL for capture messages', () => {
    expect(isStartCaptureMessage({
      type: 'START_CAPTURE',
      invocationId: 'scan-2',
      screenshotUrl: 'data:image/png;base64,abc',
      settings: DEFAULT_SETTINGS,
    })).toBe(true);
    expect(isStartCaptureMessage({ type: 'START_CAPTURE', screenshotUrl: 'data:image/png;base64,abc' })).toBe(false);
    for (const screenshotUrl of ['https://example.com/a.png', 'data:image/svg+xml,<svg/>', 'data:image/png;base64,']) {
      expect(isStartCaptureMessage({ type: 'START_CAPTURE', invocationId: 'scan-2', screenshotUrl, settings: DEFAULT_SETTINGS })).toBe(false);
    }
    expect(isStartCaptureMessage({
      type: 'START_CAPTURE', invocationId: 'scan-2', screenshotUrl: 'data:image/png;base64,abc', settings: { ...DEFAULT_SETTINGS, theme: 'neon' },
    })).toBe(false);
  });

  it('accepts only shaped open requests without deciding protocol policy', () => {
    expect(isOpenResultMessage({ type: 'OPEN_RESULT', url: 'https://example.com' })).toBe(true);
    expect(isOpenResultMessage({ type: 'OPEN_RESULT', url: 42 })).toBe(false);
  });
});
