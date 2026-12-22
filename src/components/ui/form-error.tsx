import { useEffect } from 'react';

import { ThemedText, type ThemedTextProps } from '@/components/themed-text';
import { announce } from '@/lib/announce';

type Props = {
  message: string;
  /** `footnote` under a single field. */
  type?: ThemedTextProps['type'];
  testID: string;
};

/** What stopped a save, in red, read out when it appears (also on iOS, which has no live regions). */
export function FormError({ message, type, testID }: Props) {
  useEffect(() => announce(message), [message]);
  return (
    <ThemedText type={type} themeColor="danger" role="alert" testID={testID}>
      {message}
    </ThemedText>
  );
}
