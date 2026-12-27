import { defineBackgroundTask } from '@/lib/background-task';

import { runInBackground } from './background';

jest.mock('expo-router/entry', () => ({}));
jest.mock('@/lib/background-task', () => ({ defineBackgroundTask: jest.fn() }));
jest.mock('./background', () => ({ runInBackground: jest.fn(async () => undefined) }));

// With Hive closed, Android runs only this file: no layout and no screen.
it('defines the background task while the app loads, before anything is drawn', () => {
  jest.requireActual('../../index');
  expect(defineBackgroundTask).toHaveBeenCalledWith(runInBackground);
  expect(runInBackground).not.toHaveBeenCalled();
});
