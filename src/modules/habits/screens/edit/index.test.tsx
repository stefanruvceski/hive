import { act, render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SnackbarHost } from '@/components/ui/snackbar';

import { HabitsEdit } from './index';
import { useArchiveHabit, useHabits, useRestoreHabit, useUpdateHabit } from '../../data/queries';

jest.mock('../../data/queries');
// A factory: the real module pulls in the native notifications module, which Jest cannot load.
jest.mock('../../data/reminder-notifications', () => ({
  requestReminderPermission: jest.fn().mockResolvedValue(true),
}));
jest.mock('expo-router', () => ({
  // The unsaved-changes guard (useConfirmDiscard) has its own test.
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(() => () => undefined),
  router: { dismissTo: jest.fn() },
}));

const update = jest.fn();
const archive = jest.fn();
const restore = jest.fn().mockResolvedValue(undefined);
const run = { id: 'run', name: 'Run', emoji: '🏃', timeOfDay: 'morning', position: 0 };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useHabits).mockReturnValue({ data: [run] } as never);
  jest
    .mocked(useUpdateHabit)
    .mockReturnValue({ mutate: update, isPending: false, isError: false } as never);
  jest.mocked(useArchiveHabit).mockReturnValue({ mutate: archive } as never);
  jest.mocked(useRestoreHabit).mockReturnValue({ mutateAsync: restore } as never);
});

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const renderEdit = (id = 'run') =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <HabitsEdit id={id} />
    </SafeAreaProvider>,
  );

describe('HabitsEdit', () => {
  it('opens with the habit and saves the changes', async () => {
    update.mockImplementation((_input, options) => options?.onSuccess?.());
    await renderEdit();
    const user = userEvent.setup();

    expect(screen.getByTestId('habits-edit-name').props.value).toBe('Run');
    await user.clear(screen.getByTestId('habits-edit-name'));
    await user.type(screen.getByTestId('habits-edit-name'), 'Jog');
    await user.press(screen.getByRole('radio', { name: 'Evening' }));
    await user.press(screen.getByTestId('habits-edit-save'));

    expect(update).toHaveBeenCalledWith(
      { id: 'run', name: 'Jog', emoji: '🏃', timeOfDay: 'evening' },
      expect.anything(),
    );
    expect(router.dismissTo).toHaveBeenCalledWith('/habits');
  });

  it("opens on the habit's color and saves a new one", async () => {
    jest.mocked(useHabits).mockReturnValue({ data: [{ ...run, color: 'sky' }] } as never);
    await renderEdit();
    const user = userEvent.setup();

    expect(screen.getByRole('radio', { name: 'Sky' })).toBeChecked();
    await user.press(screen.getByRole('radio', { name: 'Rose' }));
    await user.press(screen.getByTestId('habits-edit-save'));
    expect(update).toHaveBeenCalledWith(
      { id: 'run', name: 'Run', emoji: '🏃', timeOfDay: 'morning', color: 'rose' },
      expect.anything(),
    );
  });

  it('saves Automatic by leaving the color out', async () => {
    jest.mocked(useHabits).mockReturnValue({ data: [{ ...run, color: 'sky' }] } as never);
    await renderEdit();
    const user = userEvent.setup();

    await user.press(screen.getByRole('radio', { name: 'Automatic color' }));
    await user.press(screen.getByTestId('habits-edit-save'));
    expect(update).toHaveBeenCalledWith(
      { id: 'run', name: 'Run', emoji: '🏃', timeOfDay: 'morning' },
      expect.anything(),
    );
  });

  it("opens on the habit's schedule and goal and keeps them when saving", async () => {
    jest.mocked(useHabits).mockReturnValue({
      data: [
        {
          ...run,
          scheduleType: 'weekly',
          scheduleTimes: 2,
          unit: 'km',
          target: 5,
          aggregation: 'max',
        },
      ],
    } as never);
    await renderEdit();
    const user = userEvent.setup();

    expect(screen.getByTestId('habits-edit-schedule-times')).toHaveTextContent('2 times a week');
    expect(screen.getByRole('switch', { name: 'Measure an amount' })).toBeChecked();
    expect(screen.getByTestId('habits-edit-goal-unit').props.value).toBe('km');
    expect(screen.getByTestId('habits-edit-goal-target').props.value).toBe('5');
    await user.press(screen.getByTestId('habits-edit-save'));
    expect(update).toHaveBeenCalledWith(
      {
        id: 'run',
        name: 'Run',
        emoji: '🏃',
        timeOfDay: 'morning',
        schedule: { type: 'weekly', days: [], times: 2 },
        goal: { unit: 'km', target: 5, aggregation: 'max' },
      },
      expect.anything(),
    );
  });

  it('opens a quit habit with its switch on and keeps it when saving', async () => {
    jest.mocked(useHabits).mockReturnValue({ data: [{ ...run, quit: true }] } as never);
    await renderEdit();

    expect(screen.getByRole('switch', { name: 'Quit habit' })).toBeChecked();
    await userEvent.setup().press(screen.getByTestId('habits-edit-save'));
    expect(update).toHaveBeenCalledWith(
      { id: 'run', name: 'Run', emoji: '🏃', timeOfDay: 'morning', quit: true },
      expect.anything(),
    );
  });

  it('archives only after the user confirms', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderEdit();
    const user = userEvent.setup();

    await user.press(screen.getByTestId('habits-edit-archive'));
    expect(archive).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0]?.[2];
    buttons?.find((b) => b.text === 'Archive')?.onPress?.();

    expect(archive).toHaveBeenCalledWith('run', expect.anything());
  });

  // E19 / E7: archiving takes the habit out of the list before the screen has closed.
  it('does not flash "no longer exists" while it closes, and offers Undo with its place', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    archive.mockImplementation((_id, options) => {
      jest.mocked(useHabits).mockReturnValue({ data: [] } as never);
      options?.onSuccess?.();
    });
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <HabitsEdit id="run" />
        <SnackbarHost />
      </SafeAreaProvider>,
    );
    const user = userEvent.setup();

    await user.press(screen.getByTestId('habits-edit-archive'));
    await act(async () => alert.mock.calls[0]?.[2]?.find((b) => b.text === 'Archive')?.onPress?.());

    expect(screen.queryByTestId('habits-edit-missing')).not.toBeOnTheScreen();
    expect(router.dismissTo).toHaveBeenCalledWith('/habits');
    await user.press(screen.getByText('Undo'));
    expect(restore).toHaveBeenCalledWith({ id: 'run', position: 0 });
  });

  it('opens with the reminder time, and clears it with the switch (E17)', async () => {
    jest.mocked(useHabits).mockReturnValue({ data: [{ ...run, reminderTime: '07:30' }] } as never);
    await renderEdit();
    const user = userEvent.setup();

    expect(screen.getByTestId('habits-edit-reminder-time')).toHaveTextContent(/07:30/);
    await user.press(screen.getByRole('switch', { name: 'Own reminder' }));
    await user.press(screen.getByTestId('habits-edit-save'));
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'run', reminderTime: null }),
      expect.anything(),
    );
  });

  it('offers a retry when archiving fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    archive.mockImplementation((_id, options) => options?.onError?.());
    await renderEdit();
    const user = userEvent.setup();

    await user.press(screen.getByTestId('habits-edit-archive'));
    alert.mock.calls[0]?.[2]?.find((b) => b.text === 'Archive')?.onPress?.();

    expect(alert).toHaveBeenLastCalledWith(
      "Couldn't archive",
      expect.any(String),
      expect.arrayContaining([expect.objectContaining({ text: 'Try again' })]),
    );
  });

  it('says so when the habit does not exist', async () => {
    await renderEdit('gone');
    expect(screen.getByTestId('habits-edit-missing')).toBeOnTheScreen();
  });

  it('shows the loading state while the habits load', async () => {
    jest.mocked(useHabits).mockReturnValue({ data: undefined, isError: false } as never);
    await renderEdit();
    expect(screen.getByTestId('habits-edit-loading')).toBeOnTheScreen();
  });
});
