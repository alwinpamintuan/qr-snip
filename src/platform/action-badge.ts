import type { ActivationFailure } from '../application/capture';
import type { MessageKey, Translator } from '../i18n/messages';

const FAILURE_MESSAGE_KEYS: Record<ActivationFailure, MessageKey> = {
  'restricted-page': 'failureRestrictedPage',
  'permission-expired': 'failurePermissionExpired',
  'capture-failed': 'failureCaptureFailed',
  'injection-failed': 'failureInjectionFailed',
  'navigation-race': 'failureNavigationRace',
  'tab-closed': 'failureTabClosed',
  'extension-invalidated': 'failureExtensionInvalidated',
};

export async function showActionError(tabId: number, failure: ActivationFailure, t: Translator): Promise<void> {
  const title = t(FAILURE_MESSAGE_KEYS[failure]);
  try {
    await Promise.all([
      browser.action.setBadgeBackgroundColor({ tabId, color: '#BA1A1A' }),
      browser.action.setBadgeText({ tabId, text: '!' }),
      browser.action.setTitle({ tabId, title }),
    ]);
    setTimeout(() => {
      void Promise.allSettled([
        browser.action.setBadgeText({ tabId, text: '' }),
        browser.action.setTitle({ tabId, title: t('actionTitle') }),
      ]);
    }, 5000);
  } catch {
    // The recovery hint cannot be displayed after the tab or extension context disappears.
  }
}
