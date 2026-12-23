import { Share } from 'react-native';

import { showSnackbar } from '@/components/ui/snackbar';

/** Opens the phone's share sheet with `message`. */
export function shareText(message: string): void {
  Share.share({ message }).catch(() =>
    showSnackbar({ message: 'Could not open sharing. Try again.', tone: 'error' }),
  );
}
