import { renderHook } from '@testing-library/react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

import { useLiveWorkout } from './use-live-workout';
import { hideLiveWorkout, onLiveTick, showLiveWorkout } from '../../data/live-workout';
import { session } from '../../domain/test-data';

jest.mock('expo-router', () => jest.requireActual('../testing-mocks').mockRouter());
jest.mock('expo-keep-awake', () => jest.requireActual('../testing-mocks').mockKeepAwake());
jest.mock('../../data/live-workout', () => ({
  showLiveWorkout: jest.fn(),
  hideLiveWorkout: jest.fn(),
  onLiveTick: jest.fn(() => () => undefined),
}));

const workout = session('2026-12-22', [], { finished: false });
const open = (onTick: () => null) =>
  renderHook(() => useLiveWorkout({ session: workout, restUntil: null, shown: true, onTick }));
const press = () => jest.mocked(onLiveTick).mock.calls.forEach(([listener]) => listener());

beforeEach(() => jest.clearAllMocks());

describe('useLiveWorkout', () => {
  it('leaves the screen on for the workout under the one that closes', async () => {
    const lower = await open(() => null);
    const upper = await open(() => null);
    const [lowerTag, upperTag] = jest.mocked(activateKeepAwakeAsync).mock.calls.map(([tag]) => tag);
    await upper.unmount();
    // The phone keeps one flag for each tag: the same tag would switch both off.
    expect(jest.mocked(deactivateKeepAwake).mock.calls).toEqual([[upperTag]]);
    expect(lowerTag).not.toBe(upperTag);
    expect(hideLiveWorkout).not.toHaveBeenCalled();
    await lower.unmount();
    expect(hideLiveWorkout).toHaveBeenCalledTimes(1);
  });

  it('ticks one set for one press when the workout is open twice', async () => {
    const lower = jest.fn(() => null);
    const upper = jest.fn(() => null);
    await open(lower);
    const top = await open(upper);
    press();
    expect(upper).toHaveBeenCalledTimes(1);
    expect(lower).not.toHaveBeenCalled();
    await top.unmount();
    press();
    expect(lower).toHaveBeenCalledTimes(1);
  });

  it('shows the next set without waiting for the screen to be drawn', async () => {
    const next = { ...workout, title: 'Next' };
    await renderHook(() =>
      useLiveWorkout({
        session: workout,
        restUntil: null,
        shown: true,
        onTick: () => ({ session: next, restUntil: 5 }),
      }),
    );
    press();
    expect(showLiveWorkout).toHaveBeenLastCalledWith(next, 5);
  });
});
