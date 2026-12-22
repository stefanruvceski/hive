import { act, render } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { useToday } from '@/hooks/use-today';
import { logAppError } from '@/lib/error-log';

import { useAddRepeats } from './data/queries';
import { SplitStartupSync } from './startup-sync';

jest.mock('./data/queries');
jest.mock('@/hooks/use-today');
jest.mock('@/lib/error-log');

type Callbacks = { onSuccess: () => void; onError: (e: Error) => void };
const mutate = jest.fn();
let onChange: (state: AppStateStatus) => void = () => {};

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-22T10:00:00') });
  jest.clearAllMocks();
  mutate.mockImplementation((_day: string, { onSuccess }: Callbacks) => onSuccess());
  jest.mocked(useAddRepeats).mockReturnValue({ mutate } as never);
  jest.mocked(useToday).mockReturnValue('2026-12-22');
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    onChange = listener as typeof onChange;
    return { remove: jest.fn() };
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const idle = () => act(async () => jest.advanceTimersByTime(10));

describe('SplitStartupSync', () => {
  it('runs after the first render, not during it, and again on a new day', async () => {
    const { rerender } = await render(<SplitStartupSync />);
    await idle();
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenLastCalledWith('2026-12-22', expect.anything());

    jest.mocked(useToday).mockReturnValue('2026-12-23');
    await rerender(<SplitStartupSync />);
    await idle();
    expect(mutate).toHaveBeenCalledTimes(2);
    expect(mutate).toHaveBeenLastCalledWith('2026-12-23', expect.anything());
  });

  it('checks again on coming back, but not every time', async () => {
    await render(<SplitStartupSync />);
    await idle();
    onChange('background');
    onChange('active');
    expect(mutate).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(2 * 60 * 60 * 1000);
    onChange('active');
    expect(mutate).toHaveBeenCalledTimes(2);
  });

  it('notes a failure and tries again on the next return', async () => {
    const error = new Error('locked');
    mutate.mockImplementationOnce((_day: string, { onError }: Callbacks) => onError(error));
    await render(<SplitStartupSync />);
    await idle();
    expect(logAppError).toHaveBeenCalledWith('split.repeats', error);

    onChange('active');
    expect(mutate).toHaveBeenCalledTimes(2);
  });
});
