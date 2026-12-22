import { render } from '@testing-library/react-native';
import { router } from 'expo-router';

import { HabitsReminderSync } from './reminder-sync';
import { useReminderTap } from '../../data/reminder-notifications';

// Named with "mock" so the factory may use it: the routes open in the root stack.
const mockStack: { routes: string[] | null } = { routes: null };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), dismissTo: jest.fn() },
  useNavigationContainerRef: () => ({
    isReady: () => mockStack.routes !== null,
    getRootState: () => ({
      routes: [
        { name: '__root', state: { routes: (mockStack.routes ?? []).map((name) => ({ name })) } },
      ],
    }),
  }),
}));
jest.mock('../../data/reminder-sync', () => ({ useReminderSync: jest.fn() }));
// A factory: the real module pulls in the native notifications module, which Jest cannot load.
jest.mock('../../data/reminder-notifications', () => ({ useReminderTap: jest.fn() }));

const tapped = (key: string | null) => jest.mocked(useReminderTap).mockReturnValue(key);

beforeEach(() => {
  jest.clearAllMocks();
  mockStack.routes = null;
});

describe('HabitsReminderSync', () => {
  it('opens Habits when a reminder was tapped, once per tap', async () => {
    tapped('a@1');
    const view = await render(<HabitsReminderSync />);
    await view.rerender(<HabitsReminderSync />);
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/habits');

    tapped('b@2');
    await view.rerender(<HabitsReminderSync />);
    expect(router.push).toHaveBeenCalledTimes(2);
  });

  it('does nothing without a tap', async () => {
    tapped(null);
    await render(<HabitsReminderSync />);

    expect(router.push).not.toHaveBeenCalled();
  });

  it('goes back to an open Habits instead of stacking a second one', async () => {
    mockStack.routes = ['index', 'habits/index', 'habits/reminders'];
    tapped('c@3');
    await render(<HabitsReminderSync />);

    expect(router.dismissTo).toHaveBeenCalledWith('/habits');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('opens it on top of another app', async () => {
    mockStack.routes = ['index', 'money/index'];
    tapped('d@4');
    await render(<HabitsReminderSync />);

    expect(router.push).toHaveBeenCalledWith('/habits');
  });
});
