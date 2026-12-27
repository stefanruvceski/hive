import { dayOrderOf } from './day-order';
import { feederHomeSummary, isPaused, type Known } from './home-summary';
import { writePlan } from './meal-plan';
import { meal, MONDAY, sundayProduct } from './test-data';

const now = new Date('2026-12-28T12:00:00');
const plan = writePlan([meal('07:30', 1), meal('17:50', 2)]);
const off = writePlan([meal('07:30', 1, { enabled: 0 })]);
const known = (over: Partial<Known> = {}): Known => ({
  online: true,
  plan,
  readAt: new Date('2026-12-28T11:52:00').toISOString(),
  signIn: false,
  ...over,
});
const paused = { at: '2026-12-27T10:00:00.000Z', plan };
const says = (state: Known | null, pause: typeof paused | null = null, at = now) =>
  feederHomeSummary(state, pause, null, at);

it('says the next meal', () => {
  expect(says(known())).toMatchObject({
    caption: 'Next meal',
    headline: '17:50',
    figure: true,
    body: '2 portions',
    label: 'Next meal, 17:50, 2 portions',
  });
  expect(says(known(), null, new Date('2026-12-28T18:00:00'))).toMatchObject({
    headline: '07:30',
    body: 'Tomorrow, 1 portion',
  });
});

it('names the day of a meal that is further away', () => {
  const thursdays = writePlan([meal('08:00', 1, { days: 0x08 })]);
  const order = dayOrderOf(sundayProduct);
  expect(feederHomeSummary(known({ plan: thursdays }), null, order, now)).toMatchObject({
    headline: '08:00',
    body: 'Thursday, 1 portion',
  });
});

it('says how old it is when Hive has not asked for a day', () => {
  const old = known({ readAt: new Date('2026-12-26T09:05:00').toISOString() });
  expect(says(old)).toMatchObject({ body: '2 portions, as of 26.12. 09:05' });
});

it('puts first what matters more', () => {
  const worst = known({ plan: off, signIn: true, online: false });
  expect(says(worst, paused)).toMatchObject({ headline: 'Paused' });
  expect(says(worst)).toMatchObject({ headline: 'Sign in again' });
  expect(says(known({ online: false }))).toMatchObject({ headline: 'Offline', body: 'Checked 11:52' }); // prettier-ignore
  expect(says(known({ plan: null }))).toMatchObject({ headline: 'No schedule' });
  expect(says(known({ plan: off }))).toMatchObject({ headline: 'No meal is on' });
  expect(says(known({ plan: '' }))).toMatchObject({ headline: 'No meal is on' });
  expect(says(null)).toMatchObject({ headline: 'Not connected' });
});

it('is no longer paused once a meal is on again', () => {
  expect(isPaused(paused, off)).toBe(true);
  expect(isPaused(paused, plan)).toBe(false);
  expect(isPaused(paused, null)).toBe(false);
  expect(isPaused(null, off)).toBe(false);
  expect(isPaused(paused, writePlan([meal('07:30', 1, { days: MONDAY })]))).toBe(false);
});
