import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';
import { readSecret, writeSecret } from '@/lib/secrets';

import { FeederConnect } from './index';
import { storedStatus } from '../../data/status';
import { type FakeTuya, fakeTuya, testIds } from '../../data/test-tuya';
import { accountState, LOGIN_WAIT_MS } from '../../data/tuya-client';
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
jest.mock('../../data/wait', () => ({ wait: async () => undefined }));

let tuya: FakeTuya;
const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(async () => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date('2026-12-28T12:00:00') });
  await openTestDatabase();
  jest.clearAllMocks();
  await writeSecret('feeder.tuya', null);
  tuya = fakeTuya();
});

async function askForCode(code: string = testIds.userCode) {
  const view = await renderFeeder(<FeederConnect />);
  await user.type(await screen.findByTestId('feeder-user-code'), code);
  await user.press(screen.getByTestId('feeder-login-start'));
  return view;
}

it('shows the code with the steps for one phone, waits, and takes the only feeder', async () => {
  const view = await askForCode();
  expect(await screen.findByTestId('feeder-login-code')).toBeOnTheScreen();
  expect(screen.getByText(/Take a screenshot/)).toBeOnTheScreen();
  expect(screen.getByTestId('feeder-login-waiting')).toBeOnTheScreen();

  tuya.confirmed = true;
  await saysSoon('snackbar', 'The feeder is connected.');
  expect(await accountState()).toBe('ready');
  expect(storedStatus()).toMatchObject({ name: 'Feeder', online: true });
  expect(router.back).toHaveBeenCalledTimes(1);

  // Nothing secret stays in memory where it can be logged.
  const keys = JSON.stringify(view.queryClient.getQueryCache().getAll().map(({ queryKey }) => queryKey)); // prettier-ignore
  expect(keys).not.toMatch(/TEST_/);
});

it('asks which one when there are several', async () => {
  tuya.devices = 2;
  await askForCode();
  tuya.confirmed = true;
  await user.press(await screen.findByTestId('feeder-choose-0', {}, { timeout: 5000 }));
  await saysSoon('snackbar', 'The feeder is connected.');
  expect(await readSecret('feeder.tuya')).toContain(testIds.device);
});

it('stops waiting after five minutes and offers a new code', async () => {
  await askForCode();
  await screen.findByTestId('feeder-login-waiting');
  await act(async () => jest.advanceTimersByTime(LOGIN_WAIT_MS + 4000));
  expect(
    await screen.findByTestId('feeder-login-expired', {}, { timeout: 5000 }),
  ).toBeOnTheScreen();
  const asked = tuya.calls.length;
  await act(async () => jest.advanceTimersByTime(60_000));
  expect(tuya.calls).toHaveLength(asked);

  await user.press(screen.getByTestId('feeder-login-again'));
  expect(await screen.findByTestId('feeder-login-waiting')).toBeOnTheScreen();
});

it('says when the user code is wrong or Tuya can not be reached', async () => {
  await askForCode('nope');
  expect(await screen.findByTestId('feeder-login-error')).toHaveTextContent(/didn’t accept/);
  tuya.connected = false;
  await user.press(screen.getByTestId('feeder-login-start'));
  await saysSoon('feeder-login-error', /Can’t reach Tuya/);
});

it('says when the account has no feeder', async () => {
  tuya.devices = 0;
  await askForCode();
  tuya.confirmed = true;
  expect(await screen.findByTestId('feeder-choose-none', {}, { timeout: 5000 })).toBeOnTheScreen();
  await waitFor(async () => expect(await accountState()).toBe('choose'));
});
