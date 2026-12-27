import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { getPermissionsAsync } from 'expo-notifications';

import { openTestDatabase } from '@/lib/db/testing';

import { FeederSettings } from './index';
import { storedSettings, writeSettings } from '../../data/settings-queries';
import { noteBackgroundCheck, readFeeder } from '../../data/status';
import { connectedTuya } from '../../data/test-connect';
import { renderFeeder, saysSoon } from '../../test-screen';

type Mocks = typeof import('../../test-mocks');
jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-secure-store', () =>
  jest.requireActual<Mocks>('../../test-mocks').mockSecureStore(),
);
jest.mock('expo-crypto', () => jest.requireActual<Mocks>('../../test-mocks').mockExpoCrypto());
jest.mock('expo-router', () => jest.requireActual<Mocks>('../../test-mocks').mockRouter());
jest.mock('expo-notifications', () => jest.requireActual<Mocks>('../../test-mocks').mockNotifications()); // prettier-ignore
jest.mock('../../data/phone-crypto', () => jest.requireActual<Mocks>('../../test-mocks').mockPhoneCrypto()); // prettier-ignore
jest.mock('@/lib/background-task', () => ({ canWorkInBackground: true }));

const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const theSwitch = () => screen.getByTestId('feeder-background');

beforeEach(async () => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date('2026-12-28T12:00:00') });
  await openTestDatabase();
  await connectedTuya();
  await readFeeder();
});

it('is off until the user turns it on, and is saved at once', async () => {
  await renderFeeder(<FeederSettings />);
  await screen.findByTestId('feeder-background');
  expect(theSwitch()).not.toBeChecked();
  expect(screen.queryByTestId('feeder-background-at')).not.toBeOnTheScreen();

  await user.press(theSwitch());
  await waitFor(() => expect(theSwitch()).toBeChecked());
  expect(storedSettings().backgroundChecks).toBe(true);
  expect(screen.getByTestId('feeder-background-at')).toHaveTextContent('Not yet');

  await user.press(theSwitch());
  await waitFor(() => expect(theSwitch()).not.toBeChecked());
  expect(storedSettings().backgroundChecks).toBe(false);
});

it('stays off without permission for notifications, and says why', async () => {
  jest
    .mocked(getPermissionsAsync)
    .mockResolvedValueOnce({ granted: false, canAskAgain: false } as never);
  await renderFeeder(<FeederSettings />);
  await user.press(await screen.findByTestId('feeder-background'));
  await saysSoon('snackbar', 'Allow notifications for Hive in the phone’s settings first.');
  expect(theSwitch()).not.toBeChecked();
  expect(storedSettings().backgroundChecks).toBe(false);
});

it('shows when Hive last checked while it was closed', async () => {
  writeSettings({ backgroundChecks: true });
  noteBackgroundCheck(new Date('2026-12-28T11:20:00'));
  await renderFeeder(<FeederSettings />);
  expect(await screen.findByTestId('feeder-background-at')).toHaveTextContent('11:20');
});
