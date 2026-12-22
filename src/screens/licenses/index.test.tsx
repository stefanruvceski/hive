import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Licenses } from './index';
import { holders } from './licenses';
import { dependencies } from '../../../package.json';

jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));

it('names every package the app is built with', () => {
  const named = new Set(holders.flatMap(({ packages }) => packages.map(({ name }) => name)));

  expect(Object.keys(dependencies).filter((name) => !named.has(name))).toEqual([]);
});

it('shows whose they are and the licence texts', async () => {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, bottom: 34, left: 0, right: 0 },
      }}>
      <Licenses />
    </SafeAreaProvider>,
  );

  expect(screen.getByText('© Meta Platforms, Inc. and affiliates')).toBeOnTheScreen();
  expect(screen.getByText('react-native (MIT)')).toBeOnTheScreen();
  expect(screen.getByText(/without restriction/)).toBeOnTheScreen();
  expect(screen.getByText(/apache.org\/licenses\/LICENSE-2.0/)).toBeOnTheScreen();
});
