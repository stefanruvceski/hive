import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { openTestDatabase } from '@/lib/db/testing';

import { FeederHistory } from './index';
import { addLog } from '../../data/log';
import { connectedTuya } from '../../data/test-connect';
import { type FakeTuya, testPlan } from '../../data/test-tuya';
import { writePlan } from '../../domain/meal-plan';
import { meal } from '../../domain/test-data';
import { answerWith, renderFeeder, saysSoon } from '../../test-screen';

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
const older = writePlan([meal('06:00', 4)]);

beforeEach(async () => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date('2026-12-28T12:00:00') });
  await openTestDatabase();
  jest.clearAllMocks();
  tuya = await connectedTuya();
});

it('says how each thing ended, and no more than is known', async () => {
  const feed = { kind: 'feed', portions: 2, note: 'Fed 2 portions' } as const;
  const rows = [
    [addLog({ ...feed, result: 'sent' }), 'Sent'],
    [addLog({ ...feed, result: 'unknown' }), 'Hive doesn’t know if it arrived'],
    [addLog({ ...feed, result: 'failed' }), 'Not sent'],
    [addLog({ ...feed, result: 'reported' }), 'Reported by the feeder'],
    [addLog({ kind: 'plan', result: 'unknown', note: 'Added 08:00' }), 'Not confirmed'],
  ] as const;
  await renderFeeder(<FeederHistory />);
  for (const [id, label] of rows) await saysSoon(`feeder-log-${id}`, new RegExp(label));
  expect(screen.queryByText(/ate|eaten|delivered/i)).not.toBeOnTheScreen();
});

it('brings back an earlier schedule after showing it, through the same way as any change', async () => {
  const id = addLog({
    kind: 'plan',
    result: 'reported',
    note: 'Deleted 06:00',
    planBefore: older,
    planAfter: testPlan,
  });
  const asked = answerWith('Use it', 'Save anyway');
  await renderFeeder(<FeederHistory />);
  await user.press(await screen.findByTestId(`feeder-restore-${id}`));
  await waitFor(() => expect(tuya.feeder.status['meal_plan']).toBe(older));
  expect(asked[0]).toEqual({
    title: 'Use this schedule again?',
    text: '06:00, 4 portions, Every day',
  });
});

it('does not offer a schedule that had a change for one day in it', async () => {
  const plans = { planBefore: older, planAfter: testPlan };
  const id = addLog({ kind: 'plan', result: 'reported', note: 'x', oneDay: true, ...plans });
  await renderFeeder(<FeederHistory />);
  await screen.findByTestId(`feeder-log-${id}`);
  expect(screen.queryByTestId(`feeder-restore-${id}`)).not.toBeOnTheScreen();
});

it('says that there is nothing yet', async () => {
  await renderFeeder(<FeederHistory />);
  expect(await screen.findByTestId('feeder-history-empty')).toBeOnTheScreen();
});
