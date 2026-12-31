// Jest only: draws a screen of Books inside what the root layout gives it.
import { render, userEvent } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SnackbarHost } from '@/components/ui/snackbar';

import { metrics } from './test-data';

export async function renderScreen(screen: ReactElement) {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      {screen}
      <SnackbarHost />
    </SafeAreaProvider>,
  );
  return userEvent.setup();
}
