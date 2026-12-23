import { act, render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { hideSnackbar, SnackbarHost } from '@/components/ui/snackbar';

import { SplitSettle } from './index';
import {
  useDeletePayment,
  useRestorePayment,
  useSavePayment,
  useSplitState,
} from '../../data/queries';
import { loaded, metrics, mutation, payment, state } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({
  // The unsaved-changes guard (useConfirmDiscard) has its own test.
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(() => () => undefined),
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() },
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSavePayment).mockReturnValue(mutation());
  jest.mocked(useDeletePayment).mockReturnValue(mutation());
});
afterEach(() => act(() => hideSnackbar()));

const renderScreen = (params: Parameters<typeof SplitSettle>[0]) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SplitSettle {...params} />
      <SnackbarHost />
    </SafeAreaProvider>,
  );

it('deletes a payment at once and offers to undo it', async () => {
  const gone = payment('p1');
  const mutateAsync = jest.fn(() => Promise.resolve());
  jest
    .mocked(useDeletePayment)
    .mockReturnValue(
      mutation(jest.fn((_id: string, o: { onSuccess: () => void }) => o.onSuccess())),
    );
  jest.mocked(useRestorePayment).mockReturnValue({ mutateAsync } as never);
  jest.mocked(useSplitState).mockReturnValue(loaded(state({ payments: [gone] })));
  await renderScreen({ id: 'p1' });
  const user = userEvent.setup();
  await user.press(screen.getByTestId('split-settle-delete'));
  await user.press(screen.getByText('Undo'));
  expect(mutateAsync).toHaveBeenCalledWith(gone);
});

it('ignores someone from a link who is not in the group', async () => {
  jest.mocked(useSplitState).mockReturnValue(loaded(state()));
  await renderScreen({ groupId: 'g1', fromId: 'bo', toId: 'me' });
  expect(screen.getByTestId('split-settle-from-ana')).toBeChecked();
});
