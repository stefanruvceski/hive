import { render, screen } from '@testing-library/react-native';
import { View } from 'react-native';

import { Layout } from '@/constants/theme';
import { logos } from '@/utils/logos';

import { HiveLogo } from './hive-logo';
import drawings from '../../../assets/logo.json';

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
        <HiveLogo logo="comb" />
        <HiveLogo logo="comb" size={96} />
      </View>,
    );

    const [usual, big] = screen.getAllByTestId('hive-logo-comb', { includeHiddenElements: true });
    expect(usual).toHaveStyle({ width: Layout.logo.size, height: Layout.logo.size });
    expect(big).toHaveStyle({ width: 96, height: 96 });
    expect(screen.queryByTestId('hive-logo-comb')).not.toBeOnTheScreen();
  });

  it.each(logos)(
    'fills every shape of $name with a gradient of its own when there are two',
    async ({ id }) => {
      await render(
        <View>
          <HiveLogo logo={id} />
          <HiveLogo logo={id} />
        </View>,
      );

      const { defined, used } = idsIn(screen.toJSON());
      // Every shape, the tile and its glow, twice.
      const gradients = 2 * (drawings.logos[id].length + 2);
      expect(defined).toHaveLength(gradients);
      expect(new Set(defined).size).toBe(gradients);
      expect(new Set(used)).toEqual(new Set(defined));
    },
  );

  it('has a drawing for every logo in Settings, and no other', () => {
    expect(Object.keys(drawings.logos)).toEqual(logos.map(({ id }) => id));
  });
});
