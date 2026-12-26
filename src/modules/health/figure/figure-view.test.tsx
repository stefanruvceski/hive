import { act, render, screen } from '@testing-library/react-native';
import { useIsFocused } from 'expo-router';

import { FigureView, type FigureViewProps } from './figure-view';
import { FigureScene } from './gl';

jest.mock('expo-gl', () => {
  const { Component, createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  // Opens one context when it appears, like the native view.
  class GLView extends Component<{ onContextCreate: (gl: object) => void }> {
    override componentDidMount() {
      this.props.onContextCreate({});
    }
    override render() {
      return createElement(View, { testID: 'surface' });
    }
  }
  return { GLView };
});
jest.mock('expo-router', () => ({ useIsFocused: jest.fn() }));
jest.mock('./gl', () => ({ FigureScene: { open: jest.fn() } }));
jest.mock('../data/exercise-queries', () => {
  const data = {
    move: { duration: 2, keys: [{ t: 0 }] },
    tracks: { swivelL: [0], swivelR: [0], shiftX: [], shiftZ: [] },
    main: ['quads'],
    helping: [],
  };
  return { useExercise: () => ({ data }) };
});

const scene = { draw: jest.fn(), close: jest.fn() };
let queue: FrameRequestCallback[] = [];
let now = 0;

/** Lets the screen ask for pictures: `count` of them at `hertz` a second. */
async function frames(count: number, hertz: number) {
  await act(async () => {
    for (let i = 0; i < count; i++) {
      now += 1000 / hertz;
      const due = queue;
      queue = [];
      for (const callback of due) callback(now);
    }
  });
}

const figure = (props: Partial<FigureViewProps> = {}) => (
  <FigureView exerciseId="kb-press" label="Press" testID="figure" {...props} />
);

beforeEach(() => {
  jest.useFakeTimers();
  queue = [];
  now = 1000;
  jest.clearAllMocks();
  jest.mocked(useIsFocused).mockReturnValue(true);
  jest.mocked(FigureScene.open).mockResolvedValue(scene as unknown as FigureScene);
  jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
    queue.push(callback);
    return queue.length;
  });
  jest.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {
    queue = [];
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('draws every picture on a 60 Hz screen and every other one on a 120 Hz screen', async () => {
  await render(figure());
  await frames(60, 60);
  expect(scene.draw.mock.calls.length).toBeGreaterThan(55);
  scene.draw.mockClear();
  await frames(120, 120);
  expect(scene.draw.mock.calls.length).toBeGreaterThan(55);
  expect(scene.draw.mock.calls.length).toBeLessThanOrEqual(61);
});

it('asks for no more frames while nothing moves, and goes on when it plays again', async () => {
  const { rerender } = await render(figure({ playing: false }));
  // It turns to its best side first.
  await frames(120, 60);
  expect(queue).toHaveLength(0);
  scene.draw.mockClear();
  await rerender(figure({ playing: true }));
  await frames(10, 60);
  expect(scene.draw).toHaveBeenCalledTimes(10);
});

it('gives its surface back when another screen has covered it for a while', async () => {
  const { rerender } = await render(figure());
  await frames(5, 60);
  jest.mocked(useIsFocused).mockReturnValue(false);
  await rerender(figure());
  await act(async () => jest.advanceTimersByTime(5_000));
  expect(screen.getByTestId('surface', { includeHiddenElements: true })).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(20_000));
  expect(screen.queryByTestId('surface', { includeHiddenElements: true })).toBeNull();
  expect(scene.close).toHaveBeenCalledTimes(1);

  jest.mocked(useIsFocused).mockReturnValue(true);
  await rerender(figure());
  expect(screen.getByTestId('surface', { includeHiddenElements: true })).toBeTruthy();
  scene.draw.mockClear();
  await frames(5, 60);
  expect(scene.draw).toHaveBeenCalled();
});
