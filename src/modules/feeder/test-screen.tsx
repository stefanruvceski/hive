// Jest only, never bundled: a screen of the feeder over the real data layer, the in-memory database
// and the fake Tuya cloud.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Alert, type AlertButton } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SnackbarHost } from '@/components/ui/snackbar';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

export async function renderFeeder(element: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, networkMode: 'always' },
      mutations: { retry: false, gcTime: Infinity, networkMode: 'always' },
    },
  });
  const view = await render(
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider initialMetrics={metrics}>
        {element}
        <SnackbarHost />
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
  return { ...view, queryClient };
}

export const saysSoon = (testID: string, text: string | RegExp) =>
  waitFor(() => expect(screen.getByTestId(testID)).toHaveTextContent(text), { timeout: 5000 });

/** Answers every question with the button of this name, and keeps what was asked. */
export function answerWith(...labels: string[]) {
  const asked: { title: string; text: string }[] = [];
  jest.spyOn(Alert, 'alert').mockImplementation((title, text, buttons: AlertButton[] = []) => {
    asked.push({ title: title ?? '', text: text ?? '' });
    const wanted = buttons.find(({ text: label }) => label && labels.includes(label));
    (wanted ?? buttons.find(({ style }) => style === 'cancel'))?.onPress?.();
  });
  return asked;
}
