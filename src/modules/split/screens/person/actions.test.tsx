import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, type AlertButton } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplitPerson } from './index';
import {
  useDeletePerson,
  useMergePeople,
  useRenamePerson,
  useSplitState,
} from '../../data/queries';
import { expense, group, loaded, metrics, mutation, state } from '../test-data';

jest.mock('../../data/queries');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

const merge = jest.fn();
const remove = jest.fn();
let buttons: AlertButton[] = [];

beforeEach(() => {
  jest.clearAllMocks();
  buttons = [];
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, b) => {
    buttons = b ?? [];
  });
  jest.mocked(useRenamePerson).mockReturnValue(mutation());
  jest.mocked(useMergePeople).mockReturnValue(mutation(merge));
  jest.mocked(useDeletePerson).mockReturnValue(mutation(remove));
});

const show = (data: ReturnType<typeof state>, id: string) => {
  jest.mocked(useSplitState).mockReturnValue(loaded(data));
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SplitPerson id={id} />
    </SafeAreaProvider>,
  );
};

it('settles up from the person, the right way round', async () => {
  await show(state({ expenses: [expense('e1', { paidBy: { ana: 100_000 } })] }), 'ana');
  await userEvent.setup().press(screen.getByTestId('split-person-settle-g1'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/split/settle',
    params: { groupId: 'g1', fromId: 'me', toId: 'ana', amount: '50000' },
  });
});

it('leaves archived groups out of the summary and labels them', async () => {
  await show(
    state({
      groups: [group('g1', { archivedAt: '2026-12-01' })],
      expenses: [expense('e1')],
    }),
    'ana',
  );
  expect(screen.getByTestId('split-person-summary')).toHaveTextContent('All settled up');
  expect(screen.getByTestId('split-person-group-g1')).toHaveTextContent(/Archived/);
});

it('deletes someone who is in no group, after asking', async () => {
  await show(state(), 'bo');
  await userEvent.setup().press(screen.getByTestId('split-person-delete'));
  expect(remove).not.toHaveBeenCalled();
  buttons.find((b) => b.text === 'Delete')?.onPress?.();
  expect(remove).toHaveBeenCalledWith('bo', expect.anything());
});

it('offers no delete to someone in a group', async () => {
  await show(state(), 'ana');
  expect(screen.queryByTestId('split-person-delete')).not.toBeOnTheScreen();
  expect(screen.getByTestId('split-person-in-groups')).toBeOnTheScreen();
});

it('merges a double entry into the other person, after asking', async () => {
  await show(state(), 'bo');
  const user = userEvent.setup();
  await user.press(screen.getByTestId('split-person-merge'));
  await user.press(screen.getByTestId('split-person-merge-ana'));
  expect(merge).not.toHaveBeenCalled();
  buttons.find((b) => b.text === 'Merge')?.onPress?.();
  expect(merge).toHaveBeenCalledWith({ fromId: 'bo', intoId: 'ana' }, expect.anything());
});
