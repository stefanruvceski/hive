import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { HabitsNew } from './index';
import { useCreateHabit } from '../../data/queries';

// The database boundary: the module's query hooks (09 §5).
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

const mutate = jest.fn();
function mockCreate(state: object = {}) {
  jest
    .mocked(useCreateHabit)
    .mockReturnValue({ mutate, isPending: false, isError: false, ...state } as never);
}

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const renderForm = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <HabitsNew />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mutate.mockReset();
  mockCreate();
});

describe('HabitsNew', () => {
  // dismissTo, not back: under a deep link Home, not the list, is below the form (#42 review).
  it('saves the name, emoji and part of the day, then goes back to the list', async () => {
    mutate.mockImplementation((_input, options) => options?.onSuccess?.());
    await renderForm();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('habits-new-name'), 'Read 10 pages');
    await user.press(screen.getByRole('radio', { name: '📚' }));
    await user.press(screen.getByRole('radio', { name: 'Evening' }));
    await user.press(screen.getByTestId('habits-new-save'));

    expect(mutate).toHaveBeenCalledWith(
      { name: 'Read 10 pages', emoji: '📚', timeOfDay: 'evening' },
      expect.anything(),
    );
    expect(router.dismissTo).toHaveBeenCalledWith('/habits');
  });

  it('saves the picked color, starting on Automatic', async () => {
    await renderForm();
    const user = userEvent.setup();

    expect(screen.getByRole('radio', { name: 'Automatic color' })).toBeChecked();
    await user.type(screen.getByTestId('habits-new-name'), 'Read');
    await user.press(screen.getByRole('radio', { name: 'Pink' }));
    await user.press(screen.getByTestId('habits-new-save'));

    expect(mutate).toHaveBeenCalledWith(
      { name: 'Read', emoji: '🎯', timeOfDay: 'anytime', color: 'pink' },
      expect.anything(),
    );
  });

  it('saves a weekly schedule', async () => {
    await renderForm();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('habits-new-name'), 'Read');
    await user.press(screen.getByTestId('habits-new-schedule-type-weekly'));
    await user.press(screen.getByRole('button', { name: 'More times' }));
    await user.press(screen.getByTestId('habits-new-save'));

    expect(mutate).toHaveBeenCalledWith(
      {
        name: 'Read',
        emoji: '🎯',
        timeOfDay: 'anytime',
        schedule: { type: 'weekly', days: [], times: 4 },
      },
      expect.anything(),
    );
  });

  it('saves chosen weekdays, and needs at least one', async () => {
    await renderForm();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('habits-new-name'), 'Gym');
    await user.press(screen.getByTestId('habits-new-schedule-type-weekdays'));
    await user.press(screen.getByRole('checkbox', { name: 'Monday' }));
    await user.press(screen.getByTestId('habits-new-save'));
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ schedule: { type: 'weekdays', days: [2, 3, 4, 5], times: 3 } }),
      expect.anything(),
    );

    for (const name of ['Tuesday', 'Wednesday', 'Thursday', 'Friday']) {
      await user.press(screen.getByRole('checkbox', { name }));
    }
    expect(screen.getByTestId('habits-new-save')).toBeDisabled();
  });

  it('saves a goal once it has a target', async () => {
    await renderForm();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('habits-new-name'), 'Water');
    await user.press(screen.getByRole('switch', { name: 'Measure an amount' }));
    expect(screen.getByTestId('habits-new-save')).toBeDisabled();
    await user.type(screen.getByTestId('habits-new-goal-unit'), 'glasses');
    await user.type(screen.getByTestId('habits-new-goal-target'), '8');
    await user.press(screen.getByTestId('habits-new-save'));

    expect(mutate).toHaveBeenCalledWith(
      {
        name: 'Water',
        emoji: '🎯',
        timeOfDay: 'anytime',
        goal: { unit: 'glasses', target: 8, aggregation: 'sum' },
      },
      expect.anything(),
    );
  });

  it('saves a quit habit with its limit', async () => {
    await renderForm();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('habits-new-name'), 'Coffee');
    await user.press(screen.getByRole('switch', { name: 'Quit habit' }));
    await user.press(screen.getByRole('switch', { name: 'Measure an amount' }));
    await user.type(screen.getByTestId('habits-new-goal-unit'), 'cups');
    await user.type(screen.getByTestId('habits-new-goal-target'), '2');
    await user.press(screen.getByTestId('habits-new-save'));

    expect(mutate).toHaveBeenCalledWith(
      {
        name: 'Coffee',
        emoji: '🎯',
        timeOfDay: 'anytime',
        quit: true,
        goal: { unit: 'cups', target: 2, aggregation: 'sum' },
      },
      expect.anything(),
    );
  });

  // E9: a limit of 0 could not be saved, and the dimmed Save gave no reason.
  it('says why a goal cannot be saved, and saves a limit of 0', async () => {
    await renderForm();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('habits-new-name'), 'Smoking');
    await user.press(screen.getByRole('switch', { name: 'Measure an amount' }));
    expect(screen.getByTestId('habits-new-goal-problem')).toHaveTextContent(/daily target/);
    await user.press(screen.getByRole('switch', { name: 'Quit habit' }));
    expect(screen.getByTestId('habits-new-goal-problem')).toHaveTextContent(/unit/);
    await user.type(screen.getByTestId('habits-new-goal-unit'), 'cigarettes');
    await user.type(screen.getByTestId('habits-new-goal-target'), '0');
    expect(screen.queryByTestId('habits-new-goal-problem')).not.toBeOnTheScreen();
    await user.press(screen.getByTestId('habits-new-save'));

    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        quit: true,
        goal: { unit: 'cigarettes', target: 0, aggregation: 'sum' },
      }),
      expect.anything(),
    );
  });

  it('asks for a name once the field was left empty', async () => {
    await renderForm();

    expect(screen.getByTestId('habits-new-name')).toHaveProp('autoFocus', true);
    expect(screen.queryByTestId('habits-new-name-problem')).not.toBeOnTheScreen();
    await fireEvent(screen.getByTestId('habits-new-name'), 'blur');
    expect(screen.getByTestId('habits-new-name-problem')).toBeOnTheScreen();
  });

  it('saves a reminder of its own, at the picked time (E17)', async () => {
    await renderForm();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('habits-new-name'), 'Pills');
    await user.press(screen.getByRole('switch', { name: 'Own reminder' }));
    await user.press(screen.getByTestId('habits-new-reminder-time'));
    const picked = new Date(2026, 0, 1, 7, 45);
    await fireEvent(screen.getByTestId('habits-new-reminder-picker'), 'valueChange', {}, picked);
    await user.press(screen.getByTestId('habits-new-save'));

    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Pills', reminderTime: '07:45' }),
      expect.anything(),
    );
  });

  // isPending only disables Save after a re-render, and a SQLite write settles at once, before the
  // form has animated out. Two quick taps must still save once (#42 review).
  it('saves once when Save is tapped twice quickly', async () => {
    mutate.mockImplementation((_input, options) => {
      options?.onSuccess?.();
      options?.onSettled?.();
    });
    await renderForm();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('habits-new-name'), 'Run');
    await user.press(screen.getByTestId('habits-new-save'));
    await user.press(screen.getByTestId('habits-new-save'));

    expect(mutate).toHaveBeenCalledTimes(1);
  });

  it('goes back to the list, like Save', async () => {
    await renderForm();

    await userEvent.setup().press(screen.getByRole('button', { name: 'Back' }));
    expect(router.dismissTo).toHaveBeenCalledWith('/habits');
  });

  it('starts with 🎯 and Anytime chosen', async () => {
    await renderForm();

    expect(screen.getByRole('radio', { name: '🎯' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Anytime' })).toBeChecked();
  });

  it('disables Save while the name is empty or only spaces', async () => {
    await renderForm();
    const user = userEvent.setup();

    expect(screen.getByTestId('habits-new-save')).toBeDisabled();
    await user.type(screen.getByTestId('habits-new-name'), '   ');
    expect(screen.getByTestId('habits-new-save')).toBeDisabled();
    await user.press(screen.getByTestId('habits-new-save'));
    expect(mutate).not.toHaveBeenCalled();
  });

  it('disables Save while the habit is being saved', async () => {
    mockCreate({ isPending: true });
    await renderForm();

    await userEvent.setup().type(screen.getByTestId('habits-new-name'), 'Run');
    expect(screen.getByTestId('habits-new-save')).toBeDisabled();
  });

  it('stays on the form with the input kept and a retryable error when saving fails', async () => {
    mockCreate({ isError: true });
    mutate.mockImplementation((_input, options) => {
      options?.onError?.(new Error('disk full'));
      options?.onSettled?.();
    });
    await renderForm();
    const user = userEvent.setup();

    await user.type(screen.getByTestId('habits-new-name'), 'Run');
    await user.press(screen.getByTestId('habits-new-save'));

    expect(router.dismissTo).not.toHaveBeenCalled();
    expect(screen.getByTestId('habits-new-error')).toHaveTextContent(
      "Couldn't save the habit. Try again.",
    );
    expect(screen.getByTestId('habits-new-name')).toHaveDisplayValue('Run');
    expect(screen.getByTestId('habits-new-save')).toBeEnabled();
    // Retryable: the double-save guard is released after an error.
    await user.press(screen.getByTestId('habits-new-save'));
    expect(mutate).toHaveBeenCalledTimes(2);
  });
});
