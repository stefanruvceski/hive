import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';

import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import { addLog } from './log';
import { feederSearchRows } from './search-rows';
import { useDeletePreset, usePresets, useSavePreset } from './settings-queries';
import { readFeeder, storedStatus } from './status';
import { connectedTuya } from './test-connect';
import { type FakeTuya, testPlan } from './test-tuya';
import { useFeederTypedActions } from './typed-actions';
import { feederWeekReport } from './week-report';
import { sundayProduct } from '../domain/test-data';

type Mocks = typeof import('../test-mocks');
jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-secure-store', () => jest.requireActual<Mocks>('../test-mocks').mockSecureStore());
jest.mock('expo-crypto', () => jest.requireActual<Mocks>('../test-mocks').mockExpoCrypto());
jest.mock('expo-router', () => jest.requireActual<Mocks>('../test-mocks').mockRouter());
jest.mock('./phone-crypto', () => jest.requireActual<Mocks>('../test-mocks').mockPhoneCrypto());
jest.mock('./status-queries', () => ({ useFeederStatus: jest.fn() }));

let tuya: FakeTuya;
const preset = (name: string) => ({ name, plan: testPlan, productId: sundayProduct });

beforeEach(async () => {
  await openTestDatabase();
  tuya = await connectedTuya();
  await readFeeder();
});

it('keeps presets by name', async () => {
  await runMutation(useSavePreset, preset(' Diet '));
  await runMutation(useSavePreset, { ...preset('Diet'), plan: '' });
  const [kept, ...others] = await readQuery(usePresets);
  expect(others).toEqual([]);
  expect(kept).toMatchObject({ name: 'Diet', plan: '' });
  await expect(runMutation(useSavePreset, preset(' '))).rejects.toThrow('needs a name');
  await runMutation(useDeletePreset, kept!.id);
  expect(await readQuery(usePresets)).toEqual([]);
});

it('is found by Search: meals and presets', async () => {
  await runMutation(useSavePreset, preset('Diet'));
  expect(feederSearchRows()).toEqual([
    expect.objectContaining({ title: '07:30 meal', detail: '1 portion · Every day', href: '/feeder/schedule' }),
    expect.objectContaining({ title: '18:00 meal', detail: '2 portions · Every day' }),
    expect.objectContaining({ title: 'Diet', detail: 'Preset, 3 portions a day' }),
  ]); // prettier-ignore
});

it('only opens the feed sheet for "feed 2", and feeds nothing', async () => {
  const { useFeederStatus } = jest.requireMock<{ useFeederStatus: jest.Mock }>('./status-queries');
  useFeederStatus.mockReturnValue({ data: storedStatus() });
  const { result, rerender } = await renderHook((text: string) => useFeederTypedActions(text), {
    initialProps: 'feed 2',
  });
  expect(result.current).toHaveLength(1);
  await act(async () => result.current[0]?.run());
  expect(router.push).toHaveBeenCalledWith({ pathname: '/feeder', params: { feed: '2' } });
  expect(tuya.commands).toEqual([]);

  await rerender('feed 13');
  expect(result.current).toEqual([]);
  useFeederStatus.mockReturnValue({ data: null });
  await rerender('feed 2');
  expect(result.current).toEqual([]);
});

it('tells Your week what Hive did', () => {
  jest.useFakeTimers({ now: new Date('2026-12-28T00:30:00') });
  addLog({ kind: 'feed', result: 'sent', portions: 2, note: 'Fed 2 portions' });
  expect(feederWeekReport('2026-12-28').lines).toEqual([
    { id: 'feeder-by-hand', label: 'Portions by hand', value: '2' },
  ]);
  expect(feederWeekReport('2026-12-21').lines).toEqual([]);
});
