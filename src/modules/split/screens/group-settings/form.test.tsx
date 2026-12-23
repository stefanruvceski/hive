import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SplitGroupSettings } from './index';
import { useArchiveGroup, useDeleteGroup, useSaveGroup, useSplitState } from '../../data/queries';
import { expense, group, loaded, metrics, mutation, payment, state } from '../test-data';

const mockPreventRemove = jest.fn((_dirty: boolean) => () => undefined);
jest.mock('../../data/queries');
jest.mock('expo-router', () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: (dirty: boolean) => mockPreventRemove(dirty),
  router: {
    push: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
    replace: jest.fn(),
    dismissTo: jest.fn(),
  },
}));

const save = jest.fn();
const archive = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  save.mockReset();
  archive.mockReset();
  jest.mocked(useSaveGroup).mockReturnValue(mutation(save));
  jest.mocked(useArchiveGroup).mockReturnValue(mutation(archive));
  jest.mocked(useDeleteGroup).mockReturnValue(mutation());
});

const show = (data: ReturnType<typeof state>, id?: string) => {
  jest.mocked(useSplitState).mockReturnValue(loaded(data));
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SplitGroupSettings id={id} />
    </SafeAreaProvider>,
  );
};

describe('SplitGroupSettings, saving', () => {
  it('makes one group on a quick second tap', async () => {
    await show(state());
    const user = userEvent.setup();
    await user.type(screen.getByTestId('split-group-settings-name'), 'Greece');
    await user.press(screen.getByTestId('split-group-settings-save'));
    await user.press(screen.getByTestId('split-group-settings-save'));
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('asks before unsaved changes are left', async () => {
    await show(state(), 'g1');
    expect(mockPreventRemove).toHaveBeenLastCalledWith(false);
    await userEvent.setup().type(screen.getByTestId('split-group-settings-name'), '!');
    expect(mockPreventRemove).toHaveBeenLastCalledWith(true);
  });

  it('says when the group is gone', async () => {
    await show(state(), 'gone');
    expect(screen.getByTestId('split-group-settings-missing')).toBeOnTheScreen();
    expect(screen.queryByTestId('split-group-settings-save')).not.toBeOnTheScreen();
  });
});

describe('SplitGroupSettings, people', () => {
  it('uses the person who already has the typed name', async () => {
    await show(state());
    const user = userEvent.setup();
    await user.type(screen.getByTestId('split-group-settings-name'), 'Greece');
    await user.type(screen.getByTestId('split-group-settings-new-name'), ' ana ');
    await user.press(screen.getByTestId('split-group-settings-new-add'));
    expect(screen.getByTestId('split-group-settings-member-ana')).toBeChecked();
    await user.press(screen.getByTestId('split-group-settings-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ memberIds: ['ana'], newNames: [] }),
      expect.anything(),
    );
  });

  it('needs a part of the default split for a new member, and saves it', async () => {
    const shared = group('g1', { defaultMethod: 'percent', defaultValues: '{"me":60,"ana":40}' });
    await show(state({ groups: [shared] }), 'g1');
    const user = userEvent.setup();
    await user.type(screen.getByTestId('split-group-settings-new-name'), 'Cleo');
    await user.press(screen.getByTestId('split-group-settings-new-add'));
    await user.press(screen.getByTestId('split-group-settings-save'));
    expect(screen.getByTestId('split-group-settings-error')).toHaveTextContent(/Set Cleo’s part/);
    expect(save).not.toHaveBeenCalled();

    await user.clear(screen.getByTestId('split-group-settings-default-me'));
    await user.type(screen.getByTestId('split-group-settings-default-me'), '40');
    await user.type(screen.getByTestId('split-group-settings-default-new-0'), '20');
    await user.press(screen.getByTestId('split-group-settings-save'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        newNames: ['Cleo'],
        newDefaults: [20],
        defaultValues: { me: 40, ana: 40 },
      }),
      expect.anything(),
    );
  });

  it('fixes the currency when there are only payments', async () => {
    await show(state({ payments: [payment('p1')] }), 'g1');
    expect(screen.getByTestId('split-group-settings-currency-locked')).toBeOnTheScreen();
  });

  it('keeps someone with a payment in the group', async () => {
    await show(state({ payments: [payment('p1')] }), 'g1');
    expect(screen.getByTestId('split-group-settings-member-ana')).toBeDisabled();
  });
});

describe('SplitGroupSettings, archiving', () => {
  it('names what is still open before archiving', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await show(state({ expenses: [expense('e1')] }), 'g1');
    await userEvent.setup().press(screen.getByTestId('split-group-settings-archive'));
    expect(archive).not.toHaveBeenCalled();
    expect(alert.mock.calls[0]?.[1]).toContain('Ana → You: 500 RSD');
    alert.mock.calls[0]?.[2]?.find((b) => b.text === 'Archive')?.onPress?.();
    expect(archive).toHaveBeenCalledWith({ id: 'g1', archived: true }, expect.anything());
  });

  it('says when archiving failed and stays open', async () => {
    archive.mockImplementation((_v: unknown, o: { onError: () => void }) => o.onError());
    await show(state(), 'g1');
    await userEvent.setup().press(screen.getByTestId('split-group-settings-archive'));
    expect(screen.getByTestId('split-group-settings-error')).toHaveTextContent(/Could not archive/);
    expect(router.back).not.toHaveBeenCalled();
  });
});
