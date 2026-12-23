// What Search does with typed words, through the real apps and an in-memory database.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { hideSnackbar, SnackbarHost } from '@/components/ui/snackbar';
import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { runMutation } from '@/lib/db/testing/hooks';
import { useCreateHabit } from '@/modules/habits/data/queries';
import { habitsCompletions, habitsTodos } from '@/modules/habits/data/schema';
import { healthWeights } from '@/modules/health/data/schema';
import { seedCategories } from '@/modules/money/data/queries';
import { moneyCategories, moneyEntries } from '@/modules/money/data/schema';
import { hiveModules } from '@/modules/registry';
import { toIsoDate } from '@/utils/format-date';

import { TypedActions } from './typed-actions';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

let client: QueryClient;
beforeEach(async () => {
  await openTestDatabase();
  seedCategories(getDb());
  hideSnackbar();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { gcTime: Infinity } },
  });
});
afterEach(() => client.clear());

const onDone = jest.fn();

/** Like Search: the rows are gone as soon as one was used. */
function Typed({ text }: { text: string }) {
  const [used, setUsed] = useState(false);
  if (used) return null;
  const done = () => {
    setUsed(true);
    onDone();
  };
  return <TypedActions apps={hiveModules} text={text} onDone={done} />;
}

async function type(text: string) {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}>
      <QueryClientProvider client={client}>
        <Typed text={text} />
        <SnackbarHost />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  return userEvent.setup();
}
const today = () => toIsoDate(new Date());

describe('what typed words do', () => {
  it('adds an expense where the same thing went before, once, and takes it back', async () => {
    const fun = getDb()
      .select()
      .from(moneyCategories)
      .all()
      .find((category) => category.key === 'fun' && category.space === 'private')!;
    const entry = { kind: 'expense', space: 'private', amountMinor: 20_000 } as const;
    getDb()
      .insert(moneyEntries)
      .values({
        ...entry,
        id: 'before',
        amountRsdMinor: 20_000,
        currency: 'RSD',
        categoryId: fun.id,
        date: '2026-12-01',
        note: 'Kafa',
        createdAt: '2026-12-01T10:00:00.000Z',
      })
      .run();
    const stored = () => getDb().select().from(moneyEntries).all();

    const user = await type('kafa 350');
    const row = await screen.findByTestId('search-do-money-add');
    await user.press(row);

    await waitFor(() => expect(stored()).toHaveLength(2));
    expect(stored().find(({ id }) => id !== 'before')).toMatchObject({
      ...entry,
      amountMinor: 35_000,
      amountRsdMinor: 35_000,
      categoryId: fun.id,
      date: today(),
      note: 'kafa',
    });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('search-do-money-add')).not.toBeOnTheScreen();

    await user.press(await screen.findByTestId('snackbar-action'));
    await waitFor(() => expect(stored().map(({ id }) => id)).toEqual(['before']));
  });

  it('logs today’s weight and Undo removes it', async () => {
    const stored = () => getDb().select().from(healthWeights).all();
    const user = await type('82,4 kg');
    await user.press(await screen.findByTestId('search-do-health-weight'));
    await waitFor(() => expect(stored()).toMatchObject([{ date: today(), kg: 82.4 }]));
    await user.press(await screen.findByTestId('snackbar-action'));
    await waitFor(() => expect(stored()).toEqual([]));
  });

  it('adds a to-do for today', async () => {
    const user = await type('todo call mom');
    await user.press(await screen.findByTestId('search-do-habits-todo'));
    await waitFor(() =>
      expect(getDb().select().from(habitsTodos).all()).toMatchObject([
        { title: 'call mom', date: today() },
      ]),
    );
  });

  it('marks a habit done today, and does not offer it again', async () => {
    await runMutation(useCreateHabit, { name: 'Creatine', emoji: '💊', timeOfDay: 'morning' });
    const user = await type('creatine');
    await user.press(await screen.findByTestId(/^search-do-habits-done-/));
    await waitFor(() =>
      expect(getDb().select().from(habitsCompletions).all()).toMatchObject([{ date: today() }]),
    );
    await screen.unmount();
    client.clear();
    await type('creatine');
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(screen.queryByTestId(/^search-do-/)).not.toBeOnTheScreen();
  });

  it('offers nothing for words that only look for something', async () => {
    await type('maxi');
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(screen.queryByTestId(/^search-do-/)).not.toBeOnTheScreen();
  });
});
