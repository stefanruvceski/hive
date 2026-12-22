import { act, renderHook } from '@testing-library/react-native';
import { authenticateAsync, getEnrolledLevelAsync } from 'expo-local-authentication';
import { AppState, type AppStateStatus } from 'react-native';

import { lockGraceMs } from '@/utils/app-lock';

import { authenticate, resetAppLock, unlock, useAppLock } from './use-app-lock';

jest.mock('expo-local-authentication', () => ({
  authenticateAsync: jest.fn(),
  getEnrolledLevelAsync: jest.fn(),
  SecurityLevel: { NONE: 0, SECRET: 1 },
}));
jest.mock('@/lib/error-log', () => ({ logAppError: jest.fn() }));

const allow = () => jest.mocked(authenticateAsync).mockResolvedValue({ success: true });
const refuse = () =>
  jest.mocked(authenticateAsync).mockResolvedValue({ success: false, error: 'user_cancel' });

let appState: (next: AppStateStatus) => void = () => undefined;
let now = 0;

beforeEach(() => {
  jest.clearAllMocks();
  resetAppLock();
  now = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appState = listener as (next: AppStateStatus) => void;
    return { remove: jest.fn() } as never;
  });
  jest.mocked(getEnrolledLevelAsync).mockResolvedValue(1);
  allow();
});
afterEach(() => jest.restoreAllMocks());

/** Leaves Hive for `ms` and comes back. */
const leaveFor = (ms: number) =>
  act(() => {
    appState('inactive');
    appState('background');
    now += ms;
    appState('active');
  });

const unlocked = async () => {
  const { result } = await renderHook(() => useAppLock());
  await act(() => unlock('Unlock Money'));
  expect(result.current.locked).toBe(false);
  return result;
};

describe('the app lock', () => {
  it('starts locked and opens with the phone’s own check', async () => {
    const { result } = await renderHook(() => useAppLock());
    expect(result.current.locked).toBe(true);

    await act(() => unlock('Unlock Money'));

    expect(authenticateAsync).toHaveBeenCalledWith({ promptMessage: 'Unlock Money' });
    expect(result.current.locked).toBe(false);
  });

  it('stays locked when the check is cancelled', async () => {
    refuse();
    const { result } = await renderHook(() => useAppLock());

    await act(async () => expect(await unlock('Unlock Money')).toBe('failed'));

    expect(result.current.locked).toBe(true);
  });

  it('opens when the phone no longer has a passcode, so the data is not shut in', async () => {
    refuse();
    jest.mocked(getEnrolledLevelAsync).mockResolvedValue(0);
    const { result } = await renderHook(() => useAppLock());

    await act(async () => expect(await unlock('Unlock Money')).toBe('none'));

    expect(result.current.locked).toBe(false);
  });

  it('locks again after a while in the background, not after a moment', async () => {
    const result = await unlocked();

    await leaveFor(5_000);
    expect(result.current.locked).toBe(false);

    await leaveFor(lockGraceMs);
    expect(result.current.locked).toBe(true);
  });

  it('covers a private screen while Hive is not in front', async () => {
    const result = await unlocked();

    await act(() => appState('inactive'));
    expect(result.current.covered).toBe(true);
    await act(() => appState('active'));
    expect(result.current).toEqual({ locked: false, covered: false });
  });

  it('is not locked by its own prompt, however long the passcode takes', async () => {
    const { result } = await renderHook(() => useAppLock());
    let answer: (value: { success: true }) => void = () => undefined;
    jest
      .mocked(authenticateAsync)
      .mockReturnValue(new Promise((resolve) => (answer = resolve)) as never);

    const asked = unlock('Unlock Money');
    await act(async () => {
      appState('background');
      now += lockGraceMs * 2;
      answer({ success: true });
      await asked;
      appState('active');
    });

    expect(result.current.locked).toBe(false);
  });

  it('asks once at a time and survives a failing module', async () => {
    jest.mocked(authenticateAsync).mockRejectedValue(new Error('native'));
    const first = authenticate('One');
    await expect(authenticate('Two')).resolves.toBe('failed');
    await expect(first).resolves.toBe('failed');
    expect(authenticateAsync).toHaveBeenCalledTimes(1);
  });
});
