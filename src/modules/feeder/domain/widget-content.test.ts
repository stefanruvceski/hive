import { dayOrderOf } from './day-order';
import type { Known } from './home-summary';
import { type RawMeal, writePlan } from './meal-plan';
import { pausePlan } from './plan-edits';
import { defaultSettings, type Settings } from './settings';
import { meal, MONDAY, sundayProduct, TUESDAY } from './test-data';
import { feederWidgets } from './widget-content';

// Monday.
const now = new Date('2026-12-28T14:00:00');
const order = dayOrderOf(sundayProduct);
const meals = [meal('07:30', 1), meal('18:00', 2)];
const known = (plan: readonly RawMeal[] | null = meals, over: Partial<Known> = {}): Known => ({
  online: true,
  plan: plan && writePlan(plan),
  readAt: new Date('2026-12-28T13:52:00').toISOString(),
  signIn: false,
  ...over,
});
const widgets = (state: Known | null, settings: Partial<Settings> = {}, days = order) =>
  feederWidgets(state, { ...defaultSettings, ...settings }, days, now);

it('says the day with every time, and when Hive looked', () => {
  const { today, meals: coming, status } = widgets(known());
  expect(today).toEqual({
    title: 'Meals on Mon 28.12.',
    lines: [
      { time: '07:30', portions: '1 portion' },
      { time: '18:00', portions: '2 portions' },
    ],
    note: '3 portions in all',
    asOf: 'as of Mon 13:52',
  });
  expect(coming).toEqual({
    title: 'Coming meals',
    lines: [
      { time: 'Mon 18:00', portions: '2 portions' },
      { time: 'Tue 07:30', portions: '1 portion' },
      { time: 'Tue 18:00', portions: '2 portions' },
    ],
    note: '',
    asOf: 'as of Mon 13:52',
    skip: 'Skip one…',
  });
  expect(status).toEqual({ word: 'Online', line: 'Checked Mon 13:52' });
});

it('never says anything that is wrong an hour later', () => {
  const states = [
    known(),
    known(pausePlan(meals)),
    known(meals, { online: false }),
    known(meals, { signIn: true }),
    known(null),
    null,
  ];
  for (const state of states) {
    const said = JSON.stringify(widgets(state));
    expect(said).not.toMatch(/\bnext\b|\bin \d|\bago\b|tomorrow|\bnow\b|ate|eaten|fed\b/i);
  }
});

it('keeps to what fits', () => {
  const many = ['06:00', '09:00', '12:00', '15:00', '18:00', '21:00'].map((time) => meal(time));
  const { today, meals: coming } = widgets(known(many));
  expect(today.lines).toHaveLength(4);
  expect(today.note).toBe('+2 more, 6 portions in all');
  expect(coming.lines).toHaveLength(3);
  // Two at the same time are two.
  expect(widgets(known([meal('18:00', 1), meal('18:00', 2)])).meals.lines.slice(0, 2)).toEqual([
    { time: 'Mon 18:00', portions: '1 portion' },
    { time: 'Mon 18:00', portions: '2 portions' },
  ]);
});

it('takes the days of each meal into account', () => {
  const week = [meal('16:00', 1, { days: TUESDAY }), meal('17:00', 3, { days: MONDAY })];
  const { today, meals: coming } = widgets(known(week));
  expect(today.lines).toEqual([{ time: '17:00', portions: '3 portions' }]);
  expect(coming.lines.map(({ time }) => time)).toEqual(['Mon 17:00', 'Tue 16:00', 'Mon 17:00']);
});

it('offers to skip only when that can be done', () => {
  expect(widgets(known(), {}, null).meals.skip).toBeNull();
  expect(widgets(known(meals, { online: false })).meals.skip).toBeNull();
  expect(widgets(known(meals, { signIn: true })).meals.skip).toBeNull();
  expect(widgets(known(pausePlan(meals))).meals.skip).toBeNull();
});

it('says what is wrong instead of an empty list', () => {
  const paused = { paused: { at: '2026-12-28T10:00:00.000Z', plan: writePlan(meals) } };
  const pausedNow = widgets(known(pausePlan(meals)), paused);
  expect(pausedNow.status.word).toBe('Paused');
  expect(pausedNow.today).toMatchObject({ lines: [], note: 'Paused: no scheduled food' });
  expect(widgets(known([])).today.note).toBe('No meals');
  expect(widgets(known(null)).meals.note).toBe('Hive can’t read the schedule');
  expect(widgets(known(meals, { online: false })).status.word).toBe('Offline');
  expect(widgets(known(meals, { signIn: true })).status.word).toBe('Sign in again');
  expect(widgets(null)).toMatchObject({
    today: { note: 'Connect your feeder in Hive', asOf: '' },
    status: { word: 'Not connected' },
  });
});

it('puts the user’s own usual amount on Feed, and suggests none', () => {
  expect(widgets(known()).feed).toEqual({ title: 'Feed', line: 'Choose how much', portions: 1 });
  const sizes = { snack: 1, normal: 3, large: null };
  expect(widgets(known(), { sizes }).feed).toEqual({
    title: 'Feed',
    line: '3 portions…',
    portions: 3,
  });
});
