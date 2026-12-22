import { act, render } from '@testing-library/react-native';
import { router } from 'expo-router';

import { useReminderTap } from './data/reminder-notifications';
import { useReminderSync } from './data/reminder-sync';
import { HabitsStartupSync } from './startup-sync';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), dismissTo: jest.fn() },
  useNavigationContainerRef: () => ({ isReady: () => false }),
}));
jest.mock('./data/reminder-sync', () => ({ useReminderSync: jest.fn() }));
// A factory: the real module pulls in the native notifications module, which Jest cannot load.
jest.mock('./data/reminder-notifications', () => ({ useReminderTap: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe('HabitsStartupSync', () => {
  it('opens a tapped reminder at once, and plans the next ones after the first screen', async () => {
    jest.mocked(useReminderTap).mockReturnValue('startup@1');
    await render(<HabitsStartupSync />);

    expect(router.push).toHaveBeenCalledWith('/habits');
    expect(useReminderSync).not.toHaveBeenCalled();

    await act(async () => jest.runOnlyPendingTimers());
    expect(useReminderSync).toHaveBeenCalled();
  });
});
