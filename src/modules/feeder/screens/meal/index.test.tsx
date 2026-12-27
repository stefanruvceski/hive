import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';

import { FeederMeal } from './index';
import { storedOverrides } from '../../data/overrides';
import { connectedTuya } from '../../data/test-connect';
import type { FakeTuya } from '../../data/test-tuya';
import { readPlan, writePlan } from '../../domain/meal-plan';
import { meal, MONDAY, TUESDAY } from '../../domain/test-data';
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
const onFeeder = () => readPlan(String(tuya.feeder.status['meal_plan']));
const [breakfast, dinner] = [meal('07:30', 1), meal('18:00', 2)];

beforeEach(async () => {
  // Monday.
  jest.useFakeTimers({ advanceTimers: true, now: new Date('2026-12-28T12:00:00') });
  await openTestDatabase();
  jest.clearAllMocks();
  tuya = await connectedTuya();
});

const breakfastId = '7f071e0101-0';
const dinnerId = '7f12000201-0';
/** The phone's own clock dialog, in place of the picker. */
const pick = async (time: string) => {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  await user.press(screen.getByTestId('feeder-meal-time'));
  await fireEvent(
    screen.getByTestId('feeder-meal-time-picker'),
    'valueChange',
    {},
    new Date(2026, 0, 1, hour, minute),
  );
};
jest.mock('@expo/ui/community/datetime-picker', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { DateTimePicker: View };
});

it('moves a meal in one write, leaves the others alone, and closes once it is saved', async () => {
  await renderFeeder(<FeederMeal id={dinnerId} />);
  await screen.findByTestId('feeder-meal-time');
  await pick('19:15');
  expect(screen.getByTestId('feeder-meal-time')).toHaveTextContent('19:15');
  await user.press(screen.getByTestId('feeder-meal-save'));

  await saysSoon('snackbar', /Saved on the feeder/);
  expect(tuya.commands).toEqual([
    { code: 'meal_plan', value: writePlan([breakfast, meal('19:15', 2)]) },
  ]);
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('overwrites nothing when the schedule changed in the Tuya app while the form was open', async () => {
  await renderFeeder(<FeederMeal id={dinnerId} />);
  await user.press(await screen.findByTestId('feeder-meal-portions-more'));
  const elsewhere = [breakfast, dinner, meal('21:00', 1)];
  tuya.feeder.status['meal_plan'] = writePlan(elsewhere);
  // The screen even reads the new one before the user taps Save.
  jest.setSystemTime(new Date('2026-12-28T12:01:00'));
  await user.press(screen.getByTestId('feeder-meal-save'));

  await saysSoon('snackbar', /changed elsewhere/);
  expect(tuya.commands).toEqual([]);
  expect(onFeeder()).toEqual(elsewhere);
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('stays open when nothing could be saved', async () => {
  await renderFeeder(<FeederMeal id={dinnerId} />);
  await user.press(await screen.findByTestId('feeder-meal-portions-more'));
  tuya.onCommand = 'refuse';
  await user.press(screen.getByTestId('feeder-meal-save'));
  await saysSoon('snackbar', /Tuya refused this/);
  expect(router.back).not.toHaveBeenCalled();
  expect(screen.getByTestId('feeder-meal-portions')).toHaveTextContent('3');
});

it('says that a meal moved to later today feeds the cat twice', async () => {
  const asked = answerWith('Cancel');
  await renderFeeder(<FeederMeal id={breakfastId} />);
  await screen.findByTestId('feeder-meal-time');
  await pick('13:00');
  await user.press(screen.getByTestId('feeder-meal-save'));
  await waitFor(() => expect(asked).toHaveLength(1));
  expect(asked[0]?.text).toContain('07:30 already ran today');
  expect(tuya.commands).toEqual([]);
});

it('adds a meal on chosen days', async () => {
  await renderFeeder(<FeederMeal id={null} />);
  await screen.findByTestId('feeder-meal-time');
  await pick('13:00');
  await user.press(screen.getByTestId('feeder-days-week'));
  await user.press(screen.getByTestId('feeder-day-0'));
  await user.press(screen.getByTestId('feeder-meal-save'));
  // Tuesday to Friday, on a feeder whose first bit is Sunday.
  await waitFor(() =>
    expect(onFeeder()).toEqual([breakfast, dinner, meal('13:00', 1, { days: 0x3c })]),
  );
});

it('does not save a meal without days', async () => {
  await renderFeeder(<FeederMeal id={null} />);
  await screen.findByTestId('feeder-meal-time');
  await user.press(screen.getByTestId('feeder-days-end'));
  await user.press(screen.getByTestId('feeder-day-5'));
  await user.press(screen.getByTestId('feeder-day-6'));
  expect(screen.getByTestId('feeder-meal-problem')).toHaveTextContent('Choose at least one day.');
  expect(screen.getByTestId('feeder-meal-save')).toBeDisabled();
});

it('gives another amount only today, and keeps what the meal was', async () => {
  await renderFeeder(<FeederMeal id={dinnerId} />);
  await user.press(await screen.findByTestId('feeder-meal-today'));
  await user.press(screen.getByTestId('feeder-meal-portions-more'));
  await user.press(screen.getByTestId('feeder-meal-save'));
  await waitFor(() =>
    expect(onFeeder()).toEqual([
      breakfast,
      { ...dinner, days: 0x7f & ~MONDAY },
      meal('18:00', 3, { days: MONDAY }),
    ]),
  );
  expect(storedOverrides()).toMatchObject([
    { kind: 'portions', date: '2026-12-28', time: '18:00', original: dinner },
  ]);
});

it('adds an extra meal only today, if its time is still to come', async () => {
  await renderFeeder(<FeederMeal id={null} />);
  await user.press(await screen.findByTestId('feeder-meal-today'));
  expect(screen.getByTestId('feeder-meal-problem')).toHaveTextContent(/already passed today/);
  await pick('21:00');
  await user.press(screen.getByTestId('feeder-meal-save'));
  await waitFor(() =>
    expect(onFeeder()).toEqual([breakfast, dinner, meal('21:00', 1, { days: MONDAY })]),
  );
  expect(storedOverrides()).toMatchObject([{ kind: 'extra', original: null }]);
});

it('keeps the days of a feeder whose day order is not known', async () => {
  tuya.feeder.product_id = 'something-else';
  tuya.feeder.status['meal_plan'] = writePlan([breakfast, meal('18:00', 2, { days: TUESDAY })]);
  await renderFeeder(<FeederMeal id="2012000201-0" />);
  await saysSoon('feeder-meal-days', 'Some days');
  expect(screen.queryByTestId('feeder-day-0')).not.toBeOnTheScreen();
  expect(screen.queryByTestId('feeder-meal-today')).not.toBeOnTheScreen();
  await user.press(screen.getByTestId('feeder-meal-portions-more'));
  await user.press(screen.getByTestId('feeder-meal-save'));
  await waitFor(() => expect(onFeeder()).toEqual([breakfast, meal('18:00', 3, { days: TUESDAY })]));
});

it.each(['', 'ffffffffff-0', '7f071e0101-1'])('says when the meal %p is not there', async (id) => {
  await renderFeeder(<FeederMeal id={id} />);
  expect(await screen.findByTestId('feeder-meal-gone')).toBeOnTheScreen();
});

it('starts a duplicate from the same meal', async () => {
  await renderFeeder(<FeederMeal id={dinnerId} />);
  await user.press(await screen.findByTestId('feeder-meal-duplicate'));
  expect(router.replace).toHaveBeenCalledWith({
    pathname: '/feeder/meal-new',
    params: { from: dinnerId },
  });
  await screen.unmount();
  await renderFeeder(<FeederMeal id={null} from={dinnerId} />);
  await saysSoon('feeder-meal-time', '18:00');
  expect(screen.getByTestId('feeder-meal-portions')).toHaveTextContent('2');
});
