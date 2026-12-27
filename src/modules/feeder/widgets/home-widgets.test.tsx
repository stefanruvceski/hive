// The widgets are for Android only; Jest runs as iOS, so the file is asked for by name.
import { updateHomeWidgets } from './home-widgets.android';
import { writePlan } from '../domain/meal-plan';
import { defaultSettings } from '../domain/settings';
import { meal } from '../domain/test-data';
import { feederWidgets } from '../domain/widget-content';

const mockSnapshot = jest.fn();
jest.mock('expo-widgets', () => ({
  createWidget: (name: string) => ({
    updateSnapshot: (props: unknown) => mockSnapshot(name, props),
  }),
}));
jest.mock('@expo/ui/jetpack-compose', () => ({}));
jest.mock('@expo/ui/jetpack-compose/modifiers', () => ({}));
jest.mock('expo-linking', () => ({
  createURL: (path: string, options?: { queryParams: Record<string, string> }) =>
    `hive:/${path}${options ? `?${new URLSearchParams(options.queryParams)}` : ''}`,
}));

beforeEach(() => jest.clearAllMocks());

it('tells all four what is new, with links that only open a screen', () => {
  const known = {
    online: true,
    plan: writePlan([meal('18:00', 2)]),
    readAt: '2026-12-28T12:52:00.000Z',
    signIn: false,
  };
  const sizes = { snack: null, normal: 2, large: null };
  updateHomeWidgets(
    feederWidgets(known, { ...defaultSettings, sizes }, null, new Date('2026-12-28T14:00:00')),
  );
  expect(mockSnapshot.mock.calls.map(([name, props]) => [name, props.url, props.skipUrl])).toEqual([
    ['FeederToday', 'hive://feeder', undefined],
    ['FeederFeed', 'hive://feeder?feed=2', undefined],
    ['FeederNext', 'hive://feeder', 'hive://feeder?skip=1'],
    ['FeederStatus', 'hive://feeder', undefined],
  ]);
});

it('are all in the app config: one that is not would stay empty on the phone', () => {
  const { default: config } = jest.requireActual<{
    default: (context: object) => { plugins: unknown[] };
  }>('../../../../app.config');
  const widgets = config({ config: {} })
    .plugins.filter((plugin) => Array.isArray(plugin))
    .find(([name]) => name === './plugins/with-android-widgets.js')?.[1] as { name: string }[];
  const names = widgets.map(({ name }) => name).filter((name) => name.startsWith('Feeder'));
  updateHomeWidgets(feederWidgets(null, defaultSettings, null, new Date()));
  expect(names).toEqual(mockSnapshot.mock.calls.map(([name]) => name));
});
