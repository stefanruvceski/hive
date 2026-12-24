import { render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplitGroupSettings } from './index';
import { useArchiveGroup, useDeleteGroup, useSaveGroup, useSplitState } from '../../data/queries';
import { expense, loaded, metrics, mutation, state } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({
  // The unsaved-changes guard (useConfirmDiscard) has its own test.
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(() => () => undefined),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
}));

const save = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSaveGroup).mockReturnValue(mutation(save));
  jest.mocked(useArchiveGroup).mockReturnValue(mutation());
  jest.mocked(useDeleteGroup).mockReturnValue(mutation());
});

const renderScreen = (id?: string) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SplitGroupSettings id={id} />
    </SafeAreaProvider>,
  );

describe('SplitGroupSettings', () => {
  it('creates a trip with an existing and a new person', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('split-group-settings-name'), 'Greece');
    await user.press(screen.getByTestId('split-group-settings-member-ana'));
    await user.type(screen.getByTestId('split-group-settings-new-name'), 'Cleo');
    await user.press(screen.getByTestId('split-group-settings-new-add'));
    await user.press(screen.getByTestId('split-group-settings-currency-EUR'));
    await user.press(screen.getByTestId('split-group-settings-save'));

    expect(save).toHaveBeenCalledWith(
      {
        id: null,
        name: 'Greece',
        kind: 'trip',
        currency: 'EUR',
        simplify: true,
        memberIds: ['ana'],
        newNames: ['Cleo'],
        defaultMethod: null,
        defaultValues: null,
      },
      expect.anything(),
    );
  });

  it('saves a 60/40 default split', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen('g1');
    const user = userEvent.setup();

    await user.press(screen.getByTestId('split-group-settings-default-percent'));
    await user.type(screen.getByTestId('split-group-settings-default-me'), '60');
    await user.type(screen.getByTestId('split-group-settings-default-ana'), '40');
    await user.press(screen.getByTestId('split-group-settings-save'));

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'g1',
        defaultMethod: 'percent',
        defaultValues: { me: 60, ana: 40 },
      }),
      expect.anything(),
    );
  });

  it('rejects a default that is not 100 %', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen('g1');
    const user = userEvent.setup();

    await user.press(screen.getByTestId('split-group-settings-default-percent'));
    await user.type(screen.getByTestId('split-group-settings-default-me'), '50');
    await user.press(screen.getByTestId('split-group-settings-save'));

    expect(screen.getByTestId('split-group-settings-error')).toHaveTextContent(/add up to 100/);
    expect(save).not.toHaveBeenCalled();
  });

  it('fixes the currency once there are expenses', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state({ expenses: [expense('e1')] })));
    await renderScreen('g1');

    expect(screen.getByTestId('split-group-settings-currency-locked')).toBeOnTheScreen();
    expect(screen.getByTestId('split-group-settings-archive')).toBeOnTheScreen();
  });
});
