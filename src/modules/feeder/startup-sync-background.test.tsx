import { act, waitFor } from '@testing-library/react-native';

import { setBackgroundTask } from '@/lib/background-task';
import { openTestDatabase } from '@/lib/db/testing';

import { feederKeys } from './data/keys';
import { writeSettings } from './data/settings-queries';
import { forgetStatus, readFeeder } from './data/status';
import { connectedTuya } from './data/test-connect';
import { FeederStartupSync } from './startup-sync';
import { renderFeeder } from './test-screen';

type Mocks = typeof import('./test-mocks');
jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-secure-store', () => jest.requireActual<Mocks>('./test-mocks').mockSecureStore());
jest.mock('expo-crypto', () => jest.requireActual<Mocks>('./test-mocks').mockExpoCrypto());
jest.mock('expo-router', () => jest.requireActual<Mocks>('./test-mocks').mockRouter());
jest.mock('expo-notifications', () => jest.requireActual<Mocks>('./test-mocks').mockNotifications()); // prettier-ignore
jest.mock('./data/phone-crypto', () => jest.requireActual<Mocks>('./test-mocks').mockPhoneCrypto()); // prettier-ignore
jest.mock('./widgets/home-widgets', () => ({ updateHomeWidgets: jest.fn() }));
jest.mock('@/lib/background-task', () => ({ setBackgroundTask: jest.fn(async () => undefined) }));

const lastWish = () => jest.mocked(setBackgroundTask).mock.lastCall?.[0];
const becomes = (on: boolean) => waitFor(() => expect(lastWish()).toBe(on), { timeout: 5000 });

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
});

it('has no background job without a feeder, also when the switch was left on', async () => {
  writeSettings({ backgroundChecks: true });
  await renderFeeder(<FeederStartupSync />);
  await becomes(false);
  expect(setBackgroundTask).not.toHaveBeenCalledWith(true);
});

it('has the job while the switch is on, and ends it after signing out', async () => {
  await connectedTuya();
  await readFeeder();
  const { queryClient } = await renderFeeder(<FeederStartupSync />);
  const change = async (work: () => void) => {
    work();
    await act(() => queryClient.invalidateQueries({ queryKey: feederKeys.local() }));
  };
  await becomes(false);
  await change(() => writeSettings({ backgroundChecks: true }));
  await becomes(true);
  await change(() => writeSettings({ backgroundChecks: false }));
  await becomes(false);
  await change(() => writeSettings({ backgroundChecks: true }));
  await becomes(true);
  await change(forgetStatus);
  await becomes(false);
  expect(jest.mocked(setBackgroundTask).mock.calls.flat()).toEqual([
    false,
    true,
    false,
    true,
    false,
  ]);
});
