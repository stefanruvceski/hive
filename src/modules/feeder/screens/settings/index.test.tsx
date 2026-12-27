import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';
import { readSecret } from '@/lib/secrets';

import { FeederSettings } from './index';
import { readLog } from '../../data/log';
import { keepOverrides, storedOverrides } from '../../data/overrides';
import { storedSettings } from '../../data/settings-queries';
import { storedStatus } from '../../data/status';
import { connectedTuya } from '../../data/test-connect';
import type { FakeTuya } from '../../data/test-tuya';
import { meal } from '../../domain/test-data';
import { answerWith, renderFeeder } from '../../test-screen';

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
  tuya = await connectedTuya();
});

async function show() {
  await renderFeeder(<FeederSettings />);
  await screen.findByTestId('feeder-pet-name');
}

it('keeps the user’s own numbers, and suggests none', async () => {
  await show();
  expect(screen.getByTestId('feeder-set-normal')).toHaveDisplayValue('');
  await user.type(screen.getByTestId('feeder-pet-name'), 'Mica');
  await user.type(screen.getByTestId('feeder-set-normal'), '13');
  expect(screen.getByTestId('feeder-set-normal-error')).toHaveTextContent('Between 1 and 12, or empty'); // prettier-ignore
  expect(screen.getByTestId('feeder-settings-save')).toBeDisabled();

  await user.clear(screen.getByTestId('feeder-set-normal'));
  await user.type(screen.getByTestId('feeder-set-normal'), '2');
  await user.type(screen.getByTestId('feeder-daily-limit'), '6');
  await user.type(screen.getByTestId('feeder-refill'), '30');
  expect(screen.getByTestId('feeder-empty-on')).toHaveTextContent(/7/);
  await user.press(screen.getByTestId('feeder-settings-save'));
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(storedSettings()).toEqual({
    petName: 'Mica',
    sizes: { snack: null, normal: 2, large: null },
    dailyLimit: 6,
    paused: null,
    refill: { portions: 30, filledOn: '2026-12-28' },
    backgroundChecks: false,
  });
  expect(tuya.commands).toEqual([]);
});

it('shows the schedule as it came, to find out the order of the days', async () => {
  await show();
  expect(screen.getByTestId('feeder-raw-0')).toHaveTextContent('7f 07 1e 01 01');
  expect(screen.getByTestId('feeder-detail-product')).toHaveTextContent('xprj7uglkr2bfrab');
  expect(screen.queryByText(/TEST_/)).not.toBeOnTheScreen();
});

it('signs out after a question that names a change still waiting', async () => {
  keepOverrides([
    { id: 'a', kind: 'skip', date: '2026-12-28', time: '18:00', original: meal('18:00', 2), temporary: null }, // prettier-ignore
  ]);
  await show();
  const asked = answerWith('Cancel');
  await user.press(screen.getByTestId('feeder-sign-out'));
  expect(asked[0]?.text).toContain('can’t put it back');
  expect(await readSecret('feeder.tuya')).not.toBeNull();

  answerWith('Sign out');
  await user.press(screen.getByTestId('feeder-sign-out'));
  await waitFor(async () => expect(await readSecret('feeder.tuya')).toBeNull());
  expect(await screen.findByTestId('feeder-not-connected')).toBeOnTheScreen();
  expect(await readSecret('feeder.tuya')).toBeNull();
  expect(storedStatus()).toBeNull();
  expect(storedOverrides()).toEqual([]);
});

it('resets the feeder only after the word is typed', async () => {
  await show();
  await user.press(screen.getByTestId('feeder-reset'));
  expect(screen.getByTestId('feeder-reset-send')).toBeDisabled();
  await user.type(screen.getByTestId('feeder-reset-word'), 'reset');
  expect(screen.getByTestId('feeder-reset-send')).toBeDisabled();
  expect(tuya.commands).toEqual([]);

  await user.clear(screen.getByTestId('feeder-reset-word'));
  await user.type(screen.getByTestId('feeder-reset-word'), 'RESET');
  await user.press(screen.getByTestId('feeder-reset-send'));
  await waitFor(() => expect(tuya.commands).toEqual([{ code: 'factory_reset', value: true }]));
  // The schedule from before stays in the history.
  await waitFor(() =>
    expect(readLog()).toMatchObject([
      { kind: 'reset', result: 'sent', planBefore: expect.any(String) },
    ]),
  );
});
