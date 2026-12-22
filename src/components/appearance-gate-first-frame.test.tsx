import { render } from '@testing-library/react-native';
import { Appearance } from 'react-native';

import { useAppSettings } from '@/hooks/use-app-settings';
import { defaultAppSettings } from '@/utils/app-settings';
import { getNumberFormat } from '@/utils/number-format';

import { AppearanceGate } from './appearance-gate';

// A file of its own: "applied since the app started" is module state, so only the first render of a
// test file is a cold start.
jest.mock('@/hooks/use-app-settings');
jest.mock('expo-splash-screen', () => ({ hideAsync: jest.fn(() => Promise.resolve()) }));

it('mounts no screen before the saved scheme and number format are in force', async () => {
  const order: string[] = [];
  jest.spyOn(Appearance, 'setColorScheme').mockImplementation((scheme) => {
    order.push(`scheme ${scheme}`);
  });
  jest.mocked(useAppSettings).mockReturnValue({
    isPending: false,
    data: { ...defaultAppSettings, appearance: 'dark', numberFormat: 'en' },
  } as never);
  function Screen() {
    order.push(`screen ${getNumberFormat()}`);
    return null;
  }

  await render(
    <AppearanceGate>
      <Screen />
    </AppearanceGate>,
  );

  expect(order[0]).toBe('scheme dark');
  expect(order.slice(1)).toEqual(order.slice(1).map(() => 'screen en'));
  expect(order.length).toBeGreaterThan(1);
});
