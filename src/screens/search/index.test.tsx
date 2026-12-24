import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { unlock, useAppLock } from '@/hooks/use-app-lock';
import { useAppSettings } from '@/hooks/use-app-settings';
import { useHomeLayout } from '@/hooks/use-home-layout';
import type { HiveModule } from '@/modules/registry';
import { searchableText, type SearchRow } from '@/utils/app-search';
import { defaultAppSettings } from '@/utils/app-settings';

import { Search } from './index';

const mockModules: HiveModule[] = [];
jest.mock('@/modules/registry', () => ({
  get hiveModules() {
    return mockModules;
  },
}));
jest.mock('@/hooks/use-app-lock', () => ({ unlock: jest.fn(), useAppLock: jest.fn() }));
jest.mock('@/hooks/use-app-settings');
jest.mock('@/hooks/use-home-layout');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useIsFocused: () => true,
}));

const row = (id: string, title: string): SearchRow => ({
  id,
  title,
  detail: 'Entry',
  date: '2026-12-10',
  href: { pathname: '/money/entry', params: { id } },
  text: searchableText([title]),
});
const app = (id: string, searchRows: () => SearchRow[], lockable = false): HiveModule => ({
  id,
  title: id === 'money' ? 'Money' : 'Split',
  description: 'An app',
  icon: { ios: 'star', android: 'star', web: 'star' },
  tint: 'money',
  group: 'money',
  href: '/',
  searchRows,
  lockable,
});
const moneyRows = jest.fn(() => [row('m1', 'Ručak')]);
const splitRows = jest.fn(() => [row('s1', 'Ručak u gradu')]);

const settings = (lockedApps: string[]) =>
  jest
    .mocked(useAppSettings)
    .mockReturnValue({ data: { ...defaultAppSettings, lockedApps } } as never);
const lock = (locked: boolean) =>
  jest.mocked(useAppLock).mockReturnValue({ locked, covered: false });

const ui = (queryClient: QueryClient) => (
  <QueryClientProvider client={queryClient}>
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}>
      <Search />
    </SafeAreaProvider>
  </QueryClientProvider>
);
let client: QueryClient;
const newClient = () => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return client;
};
afterEach(() => client.clear());

beforeEach(() => {
  jest.clearAllMocks();
  mockModules.splice(0, 2, app('money', moneyRows, true), app('split', splitRows));
  settings([]);
  lock(false);
  jest.mocked(useHomeLayout).mockReturnValue({ data: { groups: [], apps: [] } } as never);
});

describe('Search', () => {
  it('lists what matches under each app and opens it', async () => {
    await render(ui(newClient()));
    const user = userEvent.setup();
    expect(screen.queryByTestId('search-empty')).not.toBeOnTheScreen();
    await user.type(screen.getByTestId('search-query'), 'rucak');

    await waitFor(() => expect(screen.getByTestId('search-result-m1')).toBeOnTheScreen());
    expect(screen.getByText('Money')).toBeOnTheScreen();
    expect(screen.getByTestId('search-result-s1')).toBeOnTheScreen();
    await user.press(screen.getByTestId('search-result-m1'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/money/entry', params: { id: 'm1' } });
  });

  it('says when nothing matches', async () => {
    await render(ui(newClient()));
    await userEvent.setup().type(screen.getByTestId('search-query'), 'xyz');
    await waitFor(() => expect(screen.getByTestId('search-empty')).toBeOnTheScreen());
  });

  it('finds what was saved while it is open', async () => {
    await render(ui(newClient()));
    await userEvent.setup().type(screen.getByTestId('search-query'), 'coffee');
    await waitFor(() => expect(screen.getByTestId('search-empty')).toBeOnTheScreen());

    moneyRows.mockReturnValueOnce([row('m2', 'Coffee')]);
    const save = client
      .getMutationCache()
      .build(client, { mutationFn: async () => 'm2', gcTime: 0 });
    await act(async () => void (await save.execute(undefined)));
    await waitFor(() => expect(screen.getByTestId('search-result-m2')).toBeOnTheScreen());
  });

  it('never reads a locked app until it is unlocked, and drops it when the lock is back', async () => {
    settings(['money']);
    lock(true);
    await render(ui(newClient()));
    const user = userEvent.setup();
    await user.type(screen.getByTestId('search-query'), 'rucak');
    await waitFor(() => expect(screen.getByTestId('search-result-s1')).toBeOnTheScreen());
    expect(moneyRows).not.toHaveBeenCalled();
    expect(screen.queryByTestId('search-result-m1')).not.toBeOnTheScreen();

    await user.press(screen.getByTestId('search-unlock'));
    expect(unlock).toHaveBeenCalledWith('Search Money');
    lock(false);
    await screen.rerender(ui(client));
    await waitFor(() => expect(screen.getByTestId('search-result-m1')).toBeOnTheScreen());

    lock(true);
    await screen.rerender(ui(client));
    expect(screen.queryByTestId('search-result-m1')).not.toBeOnTheScreen();
  });

  it('leaves out an app hidden from Home', async () => {
    jest.mocked(useHomeLayout).mockReturnValue({
      data: { groups: [], apps: [{ moduleId: 'money', hidden: true }] },
    } as never);
    await render(ui(newClient()));
    await userEvent.setup().type(screen.getByTestId('search-query'), 'rucak');
    await waitFor(() => expect(screen.getByTestId('search-result-s1')).toBeOnTheScreen());
    expect(moneyRows).not.toHaveBeenCalled();
  });

  it('shows an app that cannot be read as an error, with the others still there', async () => {
    moneyRows.mockImplementationOnce(() => {
      throw new Error('broken');
    });
    await render(ui(newClient()));
    await userEvent.setup().type(screen.getByTestId('search-query'), 'rucak');
    await waitFor(() => expect(screen.getByTestId('search-error')).toBeOnTheScreen());
    expect(screen.getByTestId('search-result-s1')).toBeOnTheScreen();
    await act(async () => undefined);
  });
});
