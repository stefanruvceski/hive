import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';
import { writeSecret } from '@/lib/secrets';

import { FeederHome } from './index';
import { readLog } from '../../data/log';
import { writeSettings } from '../../data/settings-queries';
import { readFeeder } from '../../data/status';
import { connectedTuya } from '../../data/test-connect';
import { type FakeTuya, fakeTuya } from '../../data/test-tuya';
import { writePlan } from '../../domain/meal-plan';
import { meal, MONDAY } from '../../domain/test-data';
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

/** Monday 28 December 2026. */
const at = (time: string) => jest.setSystemTime(new Date(`2026-12-28T${time}:00`));

beforeEach(async () => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date('2026-12-28T12:00:00') });
  await openTestDatabase();
  jest.clearAllMocks();
});

it('only says how to connect when nobody is signed in, and asks Tuya nothing', async () => {
  tuya = fakeTuya();
  await writeSecret('feeder.tuya', null);
  await renderFeeder(<FeederHome />);

  expect(await screen.findByText('Connect your feeder')).toBeOnTheScreen();
  await user.press(screen.getByTestId('feeder-connect'));
  expect(router.push).toHaveBeenCalledWith('/feeder/connect');
  expect(tuya.calls).toEqual([]);
});

describe('with a connected feeder', () => {
  beforeEach(async () => {
    tuya = await connectedTuya();
  });

  it('shows how it is, today’s meals and the next one', async () => {
    await renderFeeder(<FeederHome />);

    await saysSoon('feeder-online', 'Online');
    expect(screen.getByTestId('feeder-activity')).toHaveTextContent('Idle');
    expect(screen.getByTestId('feeder-report')).toHaveTextContent('1 portion');
    expect(screen.getByTestId('feeder-next')).toHaveTextContent('18:00');
    expect(screen.getByTestId('feeder-next-in')).toHaveTextContent('in 6 h');
    // 07:30 is over, but nobody saw it: not "done", not "eaten".
    expect(screen.getByTestId('feeder-today-0')).toHaveTextContent('Scheduled');
    expect(screen.getByTestId('feeder-today-1')).toHaveTextContent('Coming');
    expect(screen.getByTestId('feeder-today-total')).toHaveTextContent(
      '3 portions in the schedule, 0 by hand',
    );
  });

  it('keeps showing the last known state without a connection, with its time', async () => {
    await readFeeder();
    at('12:20');
    tuya.connected = false;
    await renderFeeder(<FeederHome />);

    expect(await screen.findByTestId('feeder-old')).toHaveTextContent(
      /Can’t reach Tuya.*Last updated 12:00/,
    );
    expect(screen.getByTestId('feeder-next')).toHaveTextContent('18:00');

    await user.press(screen.getByTestId('feeder-feed'));
    await user.press(screen.getByTestId('feeder-feed-send'));
    expect(await screen.findByTestId('feeder-feed-error')).toHaveTextContent(/Nothing was sent/);
    expect(tuya.commands).toEqual([]);
  });

  it('says so when the feeder is unplugged, and does not offer to feed', async () => {
    tuya.feeder.online = false;
    await renderFeeder(<FeederHome />);

    expect(await screen.findByTestId('feeder-offline')).toBeOnTheScreen();
    await user.press(screen.getByTestId('feeder-feed'));
    expect(screen.getByTestId('feeder-feed-why')).toHaveTextContent(/offline/);
    expect(screen.getByTestId('feeder-feed-send')).toBeDisabled();
  });

  it('asks to sign in again when Tuya ended the login', async () => {
    await readFeeder();
    at('12:20');
    tuya.renewable = false;
    tuya.accessToken = 'ENDED';
    await renderFeeder(<FeederHome />);

    const banner = await screen.findByTestId('feeder-sign-in-action');
    // Tuya is not asked again and again with a login that ended.
    const asked = tuya.calls.length;
    await act(async () => void (await jest.advanceTimersByTimeAsync(120_000)));
    expect(tuya.calls).toHaveLength(asked);
    await user.press(banner);
    expect(router.push).toHaveBeenCalledWith('/feeder/connect');
    expect(screen.getByTestId('feeder-next')).toHaveTextContent('18:00');
  });

  it('does not take a schedule it can not read for no meals', async () => {
    delete tuya.feeder.status['meal_plan'];
    await renderFeeder(<FeederHome />);

    expect(await screen.findByTestId('feeder-no-plan')).toHaveTextContent(/can’t read/);
    expect(screen.queryByTestId('feeder-schedule-link')).not.toBeOnTheScreen();
  });

  it('hides everything about weekdays for a product whose day order is not known', async () => {
    tuya.feeder.product_id = 'something-else';
    tuya.feeder.status['meal_plan'] = writePlan([
      meal('18:00', 2),
      meal('13:00', 1, { days: MONDAY }),
    ]);
    await renderFeeder(<FeederHome />);

    await saysSoon('feeder-next', '18:00');
    expect(screen.getByTestId('feeder-some-days')).toBeOnTheScreen();
    expect(screen.queryByTestId('feeder-skip-next')).not.toBeOnTheScreen();
  });

  describe('feeding', () => {
    const open = async (feed: number | null = null) => {
      await renderFeeder(<FeederHome feed={feed} />);
      if (feed === null) await user.press(await screen.findByTestId('feeder-feed'));
      await screen.findByTestId('feeder-feed-send');
    };

    it('sends exactly the amount that was confirmed, once', async () => {
      writeSettings({ sizes: { snack: 1, normal: 2, large: 5 } });
      await open();
      await user.press(screen.getByRole('radio', { name: 'Normal · 2' }));
      const send = screen.getByRole('button', { name: 'Feed 2 portions' });
      // Two taps before the screen draws again.
      await fireEvent.press(send);
      await fireEvent.press(send);

      await saysSoon('feeder-feed-result', 'Sent to the feeder');
      expect(tuya.commands).toEqual([{ code: 'manual_feed', value: 2 }]);
      expect(readLog()).toMatchObject([{ kind: 'feed', result: 'sent', portions: 2 }]);
    });

    it('says what the feeder reports, only when its number changed', async () => {
      await open(3);
      await user.press(screen.getByTestId('feeder-feed-send'));
      await saysSoon('feeder-feed-result', 'Sent to the feeder');
      tuya.feeder.status['feed_state'] = 'feeding';
      await saysSoon('feeder-feed-result', 'Feeding…');
      Object.assign(tuya.feeder.status, { feed_state: 'standby', feed_report: 3 });
      await saysSoon('feeder-feed-result', 'The feeder reports 3 portions');
      expect(readLog()).toMatchObject([{ kind: 'feed', result: 'reported', portions: 3 }]);
    });

    it('says that it does not know after a timeout, and sends nothing again', async () => {
      tuya.onCommand = 'lost';
      await open();
      await user.press(screen.getByTestId('feeder-feed-send'));
      await saysSoon('feeder-feed-result', /doesn’t know whether the feeder got this/);
      expect(screen.getByText(/Check the bowl/)).toBeOnTheScreen();
      await act(async () => jest.advanceTimersByTime(60_000));
      expect(tuya.count('/commands')).toBe(1);
    });

    it('from a link only fills in the amount', async () => {
      await open(7);
      expect(screen.getByTestId('feeder-feed-portions')).toHaveTextContent('7');
      await act(async () => jest.advanceTimersByTime(60_000));
      expect(tuya.count('/commands')).toBe(0);
    });

    it.each([
      [99, '12'],
      [0, '1'],
    ])('never offers more than the feeder gives (%s)', async (asked, shown) => {
      await open(asked);
      expect(screen.getByTestId('feeder-feed-portions')).toHaveTextContent(shown);
    });

    it('asks before going over the daily limit, with the total', async () => {
      writeSettings({ dailyLimit: 4 });
      const asked = answerWith('Cancel');
      await open(2);
      await user.press(screen.getByTestId('feeder-feed-send'));
      expect(asked).toEqual([
        { title: 'More than your daily limit', text: expect.stringContaining('5 portions') },
      ]);
      expect(tuya.commands).toEqual([]);

      answerWith('Feed anyway');
      await user.press(screen.getByTestId('feeder-feed-send'));
      await waitFor(() => expect(tuya.commands).toHaveLength(1));
    });

    it('says when the next meal is close', async () => {
      at('17:35');
      await open();
      expect(screen.getByTestId('feeder-feed-soon')).toHaveTextContent(
        'The 18:00 meal comes in 25 min: 2 portions.',
      );
    });
  });

  it('skips the next meal on that day only, and can put it back', async () => {
    const asked = answerWith('Skip');
    await renderFeeder(<FeederHome />);
    await user.press(await screen.findByTestId('feeder-skip-next'));

    await saysSoon('snackbar', /Saved on the feeder/);
    expect(asked[0]).toMatchObject({ title: 'Skip 18:00 today?' });
    const skipped = writePlan([meal('07:30', 1), meal('18:00', 2, { days: 0x7f & ~MONDAY })]);
    expect(tuya.commands).toEqual([{ code: 'meal_plan', value: skipped }]);
    expect(await screen.findByText('Skipped today')).toBeOnTheScreen();
    expect(screen.getByTestId('feeder-next')).toHaveTextContent('07:30');

    await user.press(screen.getByTestId('snackbar-action'));
    await waitFor(() =>
      expect(tuya.feeder.status['meal_plan']).toBe(writePlan([meal('07:30', 1), meal('18:00', 2)])),
    );
  });

  describe('from the widget', () => {
    it('asks before it skips, and the same link works again', async () => {
      const asked = answerWith('Cancel');
      const onAsked = jest.fn();
      await renderFeeder(<FeederHome skip onAsked={onAsked} />);
      await waitFor(() => expect(asked).toHaveLength(1));
      expect(asked[0]?.title).toBe('Skip 18:00 today?');
      expect(onAsked).toHaveBeenCalledTimes(1);
      await act(async () => jest.advanceTimersByTime(60_000));
      expect(asked).toHaveLength(1);
      expect(tuya.commands).toEqual([]);
    });

    it('says when nothing can be skipped', async () => {
      const asked = answerWith('Skip');
      tuya.feeder.product_id = 'something-else';
      const onAsked = jest.fn();
      await renderFeeder(<FeederHome skip onAsked={onAsked} />);
      await saysSoon('snackbar', /no meal that can be skipped now/);
      expect(asked).toEqual([]);
      expect(onAsked).toHaveBeenCalledTimes(1);
    });

    it('opens the feed sheet again after it was closed', async () => {
      const onAsked = jest.fn();
      const view = await renderFeeder(<FeederHome feed={2} onAsked={onAsked} />);
      await user.press(await screen.findByTestId('feeder-feed-cancel'));
      expect(onAsked).toHaveBeenCalledTimes(1);
      expect(tuya.commands).toEqual([]);
      await view.unmount();
    });
  });

  it('feeds the next meal early and skips it, unless the feeding is not certain', async () => {
    answerWith('Feed now');
    tuya.onCommand = 'lost';
    const view = await renderFeeder(<FeederHome />);
    await user.press(await screen.findByTestId('feeder-feed-next'));
    await saysSoon('snackbar', /The 18:00 meal is still on/);
    expect(tuya.commands).toEqual([{ code: 'manual_feed', value: 2 }]);
    await view.unmount();

    tuya.onCommand = 'ok';
    tuya.commands.length = 0;
    await renderFeeder(<FeederHome />);
    await user.press(await screen.findByTestId('feeder-feed-next'));
    await waitFor(() => expect(tuya.commands.map(({ code }) => code)).toEqual(['manual_feed', 'meal_plan'])); // prettier-ignore
  });
});
