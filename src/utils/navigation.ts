// Going back, safely: one implementation for every screen's back button and "saved, go back".
import { router } from 'expo-router';

/**
 * Back to the previous screen; to Home when there is none (a screen opened from a link or a
 * notification has no history, and `router.back()` would do nothing). A router without
 * `canGoBack` (a test double) is treated as having history.
 */
export function goBack(): void {
  if (typeof router.canGoBack !== 'function' || router.canGoBack()) router.back();
  else router.replace('/');
}
