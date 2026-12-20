import { render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplitPerson } from './index';
import { useRenamePerson, useSplitState } from '../../data/queries';
import { expense, group, loaded, metrics, mutation, state } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const rename = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useRenamePerson).mockReturnValue(mutation(rename));
});

const renderScreen = (id = 'ana') =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SplitPerson id={id} />
    </SafeAreaProvider>,
  );

describe('SplitPerson', () => {
  it('sums what they owe me across groups', async () => {
    jest.mocked(useSplitState).mockReturnValue(
      loaded(
        state({
          groups: [group('g1'), group('g2', { name: 'Trip', currency: 'EUR' })],
          expenses: [
            expense('e1', { amount: 1000 }),
            expense('e2', { groupId: 'g2', amount: 4000, currency: 'EUR' }),
          ],
        }),
      ),
    );
    await renderScreen();

    expect(screen.getByTestId('split-person-summary')).toHaveTextContent(/Ana owes you 5 RSD/);
    expect(screen.getByTestId('split-person-summary')).toHaveTextContent(/Ana owes you 20.00 EUR/);
    expect(screen.getByTestId('split-person-group-g2')).toHaveTextContent(/owes you/);
  });

  it('renames them', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen();
    const user = userEvent.setup();

    await user.clear(screen.getByTestId('split-person-name'));
    await user.type(screen.getByTestId('split-person-name'), 'Ana M.');
    await user.press(screen.getByTestId('split-person-save'));

    expect(rename).toHaveBeenCalledWith({ id: 'ana', name: 'Ana M.' }, expect.anything());
  });

  it('says when the person is gone', async () => {
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen('nobody');

    expect(screen.getByTestId('split-person-missing')).toBeOnTheScreen();
  });
});

describe('SplitPerson, quick second taps', () => {
  it('renames once until the first save settles, then allows another', async () => {
    let settle: (() => void) | undefined;
    rename.mockImplementation((_v: unknown, o: { onSettled: () => void }) => {
      settle = o.onSettled;
    });
    jest.mocked(useSplitState).mockReturnValue(loaded(state()));
    await renderScreen();
    const user = userEvent.setup();

    await user.press(screen.getByTestId('split-person-save'));
    await user.press(screen.getByTestId('split-person-save'));
    expect(rename).toHaveBeenCalledTimes(1);
    settle?.();
    await user.press(screen.getByTestId('split-person-save'));
    expect(rename).toHaveBeenCalledTimes(2);
  });
});
