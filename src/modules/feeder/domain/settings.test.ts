import { defaultSettings, readSettings, typedPortions } from './settings';

it('has no amounts of its own', () => {
  expect(readSettings([])).toEqual(defaultSettings);
  expect(Object.values(defaultSettings.sizes)).toEqual([null, null, null]);
  expect(defaultSettings.dailyLimit).toBeNull();
});

it('reads what was stored, and leaves out what makes no sense', () => {
  const paused = { at: '2026-12-28T10:00:00.000Z', plan: 'fwceAQE=' };
  expect(
    readSettings([
      { key: 'petName', value: ' Mica ' },
      { key: 'sizes', value: { snack: 1, normal: 2.5, large: -3, other: 9 } },
      { key: 'dailyLimit', value: 8 },
      { key: 'paused', value: paused },
      { key: 'refill', value: { portions: 60, filledOn: '2026-12-20' } },
      { key: 'unknown', value: 1 },
    ]),
  ).toEqual({
    petName: 'Mica',
    sizes: { snack: 1, normal: null, large: null },
    dailyLimit: 8,
    paused,
    refill: { portions: 60, filledOn: '2026-12-20' },
    backgroundChecks: false,
  });
  expect(
    readSettings([
      { key: 'sizes', value: null },
      { key: 'dailyLimit', value: '8' },
      { key: 'paused', value: { at: 'x', plan: 'fwUy' } },
      { key: 'refill', value: { portions: 60, filledOn: 'soon' } },
    ]),
  ).toEqual(defaultSettings);
});

it.each([
  ['', null],
  [' 3 ', 3],
  ['0', false],
  ['13', false],
  ['1.5', false],
  ['-2', false],
  ['two', false],
])('takes %p as %p', (typed, value) => {
  expect(typedPortions(typed, 12)).toBe(value);
});
