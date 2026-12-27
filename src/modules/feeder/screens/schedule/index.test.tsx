import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';

import { FeederSchedule } from './index';
import { readLog } from '../../data/log';
import { storedOverrides } from '../../data/overrides';
import { storedSettings, writeSettings } from '../../data/settings-queries';
import { connectedTuya } from '../../data/test-connect';
import type { FakeTuya } from '../../data/test-tuya';
import { readPlan, type RawMeal, writePlan } from '../../domain/meal-plan';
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

const show = async (meals?: readonly RawMeal[]) => {
  if (meals) tuya.feeder.status['meal_plan'] = writePlan(meals);
  await renderFeeder(<FeederSchedule />);
  await screen.findByTestId('feeder-schedule-total');
};
const idOf = (entry: RawMeal) => `${readHex(entry)}-0`;
const readHex = (entry: RawMeal) =>
  [entry.days, entry.hour, entry.minute, entry.portions, entry.enabled]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

/** The swipe's Delete, the way a screen reader does it. */
const swipeAway = (entry: RawMeal) =>
  fireEvent(screen.getByTestId(`feeder-meal-${idOf(entry)}`), 'accessibilityAction', {
    nativeEvent: { actionName: 'archive' },
  });

it('lists the meals by time and opens one, or a new one', async () => {
  await show([dinner, breakfast, meal('12:00', 3, { days: MONDAY, enabled: 0 })]);
  expect(screen.getAllByRole('button', { name: /portion.*,/ }).map((row) => row.props['aria-label'] ?? row.props.accessibilityLabel)).toEqual([
    '07:30, 1 portion, Every day, on',
    '12:00, 3 portions, Mon, off',
    '18:00, 2 portions, Every day, on',
  ]); // prettier-ignore
  await user.press(screen.getByTestId(`feeder-meal-${idOf(breakfast)}`));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/feeder/meal/[id]',
    params: { id: idOf(breakfast) },
  });
  await user.press(screen.getByTestId('feeder-add-meal'));
  expect(router.push).toHaveBeenCalledWith('/feeder/meal-new');
});

it('deletes a meal in one write and brings it back with Undo', async () => {
  await show();
  await swipeAway(breakfast);
  await saysSoon('snackbar', /Saved on the feeder/);
  expect(tuya.commands).toEqual([{ code: 'meal_plan', value: writePlan([dinner]) }]);

  await user.press(screen.getByTestId('snackbar-action'));
  await waitFor(() => expect(onFeeder()).toEqual([breakfast, dinner]));
  expect(readLog().map(({ note }) => note)).toEqual(
    expect.arrayContaining(['Deleted 07:30', 'Undone: Deleted 07:30']),
  );
});

it('asks once more before the last meal is turned off', async () => {
  await show([breakfast]);
  const asked = answerWith('Cancel');
  await user.press(screen.getByTestId(`feeder-toggle-${idOf(breakfast)}`));
  expect(asked).toEqual([
    { title: 'No scheduled food?', text: expect.stringContaining('no scheduled food') },
  ]);
  expect(tuya.commands).toEqual([]);

  answerWith('Turn it off');
  await user.press(screen.getByTestId(`feeder-toggle-${idOf(breakfast)}`));
  await waitFor(() => expect(onFeeder()).toEqual([{ ...breakfast, enabled: 0 }]));
});

it('does not delete the last meal: nobody knows what the feeder does without one', async () => {
  await show([{ ...breakfast, enabled: 0 }]);
  await swipeAway({ ...breakfast, enabled: 0 });
  await saysSoon('snackbar', /can’t be deleted, only turned off/);
  expect(tuya.commands).toEqual([]);
});

it('does not say "saved" when the feeder does not show it, and checks again', async () => {
  await show();
  tuya.onRead = () => {
    if (tuya.commands.length > 0) tuya.staleReads = 99;
  };
  await swipeAway(breakfast);
  await saysSoon('snackbar', /hasn’t confirmed the change/);
  expect(await screen.findByTestId('feeder-unconfirmed')).toHaveTextContent(/Deleted 07:30/);

  tuya.onRead = () => {
    tuya.staleReads = 0;
  };
  await user.press(screen.getByTestId('feeder-unconfirmed-action'));
  await saysSoon('snackbar', 'The feeder has the change.');
  expect(screen.queryByTestId('feeder-unconfirmed')).not.toBeOnTheScreen();
  expect(tuya.commands).toHaveLength(1);
});

describe('pause', () => {
  it('turns everything off after a question, says so, and resumes exactly what was on', async () => {
    const off = meal('12:00', 3, { enabled: 0 });
    await show([breakfast, off, dinner]);
    const asked = answerWith('Pause');
    await user.press(screen.getByTestId('feeder-pause'));
    expect(await screen.findByTestId('feeder-paused')).toHaveTextContent(/no scheduled food/);
    // One question, not two.
    expect(asked).toHaveLength(1);
    expect(onFeeder()?.map(({ enabled }) => enabled)).toEqual([0, 0, 0]);
    expect(storedSettings().paused).not.toBeNull();

    await user.press(screen.getByTestId('feeder-paused-action'));
    await waitFor(() => expect(onFeeder()).toEqual([breakfast, off, dinner]));
    await waitFor(() => expect(storedSettings().paused).toBeNull());
    expect(screen.queryByTestId('feeder-paused')).not.toBeOnTheScreen();
  });
});

describe('a change for one day', () => {
  const skipped = { ...dinner, days: 0x7f & ~MONDAY };

  it('is shown on its meal, and has to be put back before the meal is changed', async () => {
    const { keepOverrides } =
      jest.requireActual<typeof import('../../data/overrides')>('../../data/overrides');
    keepOverrides([
      {
        id: 'skip',
        kind: 'skip',
        date: '2026-12-28',
        time: '18:00',
        original: dinner,
        temporary: null,
      },
    ]);
    await show([breakfast, skipped]);
    expect(screen.getByText('Skipped today')).toBeOnTheScreen();
    expect(screen.getByText('2 portions · Every day')).toBeOnTheScreen();

    const asked = answerWith('Put it back');
    await user.press(screen.getByTestId(`feeder-toggle-${idOf(skipped)}`));
    expect(asked[0]?.title).toBe('This meal has a change for one day');
    await waitFor(() => expect(onFeeder()).toEqual([breakfast, dinner]));
    await waitFor(() => expect(storedOverrides()).toEqual([]));
  });
});

describe('the tools', () => {
  it('show the result before anything is sent', async () => {
    await show();
    await user.press(screen.getByTestId('feeder-tool-move'));
    await user.press(screen.getByTestId('feeder-shift-60'));
    expect(screen.getByTestId('feeder-tool-preview')).toHaveTextContent(/08:30.*19:00/);
    expect(tuya.commands).toEqual([]);
    // 07:30 already ran today; an hour later is still in the past, so there is nothing to ask.
    await user.press(screen.getByTestId('feeder-tool-save'));
    await waitFor(() => expect(onFeeder()).toEqual([meal('08:30', 1), meal('19:00', 2)]));
  });

  it('change how much food a day has, within the limit the user set', async () => {
    writeSettings({ dailyLimit: 3 });
    await show();
    const asked = answerWith('Save anyway');
    await user.press(screen.getByTestId('feeder-tool-food'));
    expect(screen.getByTestId('feeder-tool-save')).toBeDisabled();
    await user.press(screen.getByTestId('feeder-food-more'));
    await user.press(screen.getByTestId('feeder-tool-save'));
    await waitFor(() => expect(onFeeder()).toEqual([meal('07:30', 2), dinner]));
    expect(asked[0]?.text).toContain('4 portions in a day, more than your limit of 3');
  });

  it('spread the food evenly, and copy a day', async () => {
    await show([breakfast, meal('12:00', 3, { days: MONDAY })]);
    await user.press(screen.getByTestId('feeder-tool-spread'));
    await user.press(screen.getByTestId('feeder-spread-meals-more'));
    expect(screen.getByTestId('feeder-tool-preview')).toHaveTextContent(/07:00.*13:00.*19:00/);
    await user.press(screen.getByTestId('feeder-tool-cancel'));

    await user.press(screen.getByTestId('feeder-tool-copy'));
    await user.press(screen.getByTestId('feeder-copy-to-1'));
    await user.press(screen.getByTestId('feeder-tool-save'));
    await waitFor(() =>
      expect(onFeeder()).toEqual([breakfast, meal('12:00', 3, { days: MONDAY | TUESDAY })]),
    );
  });

  it('leave out weekdays for a product whose day order is not known', async () => {
    tuya.feeder.product_id = 'something-else';
    await show();
    expect(screen.getByTestId('feeder-tool-move')).toBeOnTheScreen();
    expect(screen.queryByTestId('feeder-tool-copy')).not.toBeOnTheScreen();
  });
});

it('keeps a schedule under a name and uses it again', async () => {
  await show();
  await user.press(screen.getByTestId('feeder-preset-new'));
  await user.type(screen.getByTestId('feeder-preset-name'), 'Normal');
  await user.press(screen.getByTestId('feeder-preset-save'));
  const row = await screen.findByRole('button', { name: 'Normal, 3 portions a day' });

  await swipeAway(breakfast);
  await waitFor(() => expect(onFeeder()).toEqual([dinner]));
  await saysSoon('feeder-schedule-total', 'Up to 2 portions a day');

  answerWith('Save anyway');
  await user.press(row);
  expect(screen.getByTestId('feeder-preset-plan')).toHaveTextContent(/07:30.*18:00/);
  await user.press(screen.getByTestId('feeder-preset-apply'));
  await waitFor(() => expect(onFeeder()).toEqual([breakfast, dinner]));
});
