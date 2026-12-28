import { render, screen } from '@testing-library/react-native';
import { View } from 'react-native';

import { Layout } from '@/constants/theme';

import { HiveLogo } from './hive-logo';
import logo from '../../../assets/logo.json';

/** Every `id` and every `url(#…)` in what was drawn. */
const idsIn = (tree: unknown) => {
  const text = JSON.stringify(tree);
  return {
    defined: [...text.matchAll(/"name":"(logo-[^"]+)"/g)].map(([, id]) => id),
    used: [...text.matchAll(/"brushRef":"(logo-[^"]+)"/g)].map(([, id]) => id),
  };
};

describe('HiveLogo', () => {
  it('is as big as asked, and out of the way of a screen reader', async () => {
    await render(
      <View>
        <HiveLogo />
        <HiveLogo size={96} />
      </View>,
    );

    const [usual, big] = screen.getAllByTestId('hive-logo', { includeHiddenElements: true });
    expect(usual).toHaveStyle({ width: Layout.logo.size, height: Layout.logo.size });
    expect(big).toHaveStyle({ width: 96, height: 96 });
    expect(screen.queryByTestId('hive-logo')).not.toBeOnTheScreen();
  });

  it('fills every cell with a gradient of its own logo when there are two', async () => {
    await render(
      <View>
        <HiveLogo />
        <HiveLogo />
      </View>,
    );

    const { defined, used } = idsIn(screen.toJSON());
    // Every cell, the tile and its glow, twice.
    const gradients = 2 * (logo.cells.length + 2);
    expect(defined).toHaveLength(gradients);
    expect(new Set(defined).size).toBe(gradients);
    expect(new Set(used)).toEqual(new Set(defined));
  });
});
